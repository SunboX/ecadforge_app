import { unzipSync } from 'fflate'
import { SExpressionParser, SExpressionTree } from 'kicad-toolkit/extensions'
import { AppController } from '../../src/AppController.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { EcadMissingModelSearchService } from '../../src/core/ecad/EcadMissingModelSearchService.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { createNativePcbBuffer } from './FakeNativePcbBuffers.mjs'
import { FakePartDocuments } from './FakePartDocuments.mjs'
import { FakeStepWorker } from './FakeStepWorker.mjs'

const MM_PER_METER = 1000

/**
 * Opens made-up projects in the running app and exports them, like a user who
 * does not reload the page. Every board has one part `U1`, and its model is a
 * block whose height tells it apart.
 */
export class FakeProjectSession {
    /** An Altium board. Its part finds the model by the name of the footprint. */
    static ALTIUM = new Uint8Array(
        createNativePcbBuffer(
            [
                {
                    designator: 'U1',
                    footprint: 'BLOCK',
                    pads: [{ name: '1', x: 100, y: 100 }]
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 1000, y: 0 },
                    { x: 1000, y: 800 },
                    { x: 0, y: 800 }
                ]
            }
        )
    )

    /** A KiCad board. Its part finds the model by the path in the project. */
    static KICAD = FakePartDocuments.board([
        FakePartDocuments.footprint({
            more: `(model "\${KIPRJMOD}/3d/BLOCK.step" (offset (xyz 0 0 0))
                (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))`
        })
    ])

    /** @type {AppState} */
    #state = new AppState()

    /** @type {{ [name: string]: (...values: any[]) => any }} What the app does on an input. */
    #inputs = {}

    /** @type {Uint8Array | null} */
    #download = null

    /** @type {string} */
    #status = ''

    /** @type {{ prepared: object[], services: object }} */
    #dependencies

    /**
     * Starts the app.
     * @param {{ parseEntries?: (entries: object[], options: object) => Promise<object>, githubSourceLoader?: object, modelSearchService?: object }} [options] Parts of the app that a test replaces.
     * @returns {Promise<FakeProjectSession>}
     */
    static async start(options = {}) {
        FakeStepWorker.install()
        const session = new FakeProjectSession()
        await new AppController({
            state: session.#state,
            view: session.#view(),
            analytics: { track() {} },
            modelSearchService: new EcadMissingModelSearchService(),
            pcbAssemblyExportService: new PcbAssemblyExportService({
                boardTextureRenderer: null
            }),
            parser: {
                parseEntries: (entries, parseOptions) =>
                    EcadParserService.parseEntries(entries, {
                        ...parseOptions,
                        worker: false
                    })
            },
            ...options
        }).init()
        return session
    }

    /** @returns {ReturnType<AppState['getSnapshot']>} Current app state. */
    get snapshot() {
        return this.#state.getSnapshot()
    }

    /** @returns {string} Last message to the user. */
    get status() {
        return this.#status
    }

    /**
     * Opens files in one step.
     * @param {{ [path: string]: string | Uint8Array | ArrayBuffer }} files Contents by their path.
     * @returns {Promise<void>}
     */
    async open(files) {
        await this.#inputs.bindFileSelection(
            Object.entries(files).map(([path, content]) =>
                FakeProjectSession.#file(path, content)
            )
        )
    }

    /**
     * Uses a control of the page.
     * @param {string} binding Binding of the view, such as `bindHomeNavigation`.
     * @param {...any} values What the control hands to the app.
     * @returns {any}
     */
    use(binding, ...values) {
        return this.#inputs[binding](...values)
    }

    /**
     * Exports a board and measures the models of its part.
     * @param {string} name End of the path of the board.
     * @returns {Promise<number[]>} Heights in millimeters. Empty when the part has no model.
     */
    async modelsOnBoard(name) {
        await this.#inputs.bindPcbAssemblyExport({
            documentId: this.#documentId(name),
            format: 'gltf'
        })
        const { meshes, accessors } = JSON.parse(
            new TextDecoder().decode(this.#download)
        )
        return meshes
            .filter((mesh) => mesh.name === 'component-U1')
            .map(({ primitives: [{ attributes }] }) => {
                const { min, max } = accessors[attributes.POSITION]
                return Math.round((max[1] - min[1]) * MM_PER_METER)
            })
    }

    /**
     * Exports the part for KiCad.
     * @param {string} name End of the path of the document in which it is selected.
     * @returns {Promise<{ models: number[], symbol: string }>} Heights of the model files, and the name of the symbol.
     */
    async part(name) {
        await this.#inputs.bindSelectedPartExport({
            documentId: this.#documentId(name),
            componentKey: 'U1',
            format: 'kicad'
        })
        const files = Object.entries(unzipSync(this.#download))
        const [, library] = files.find(([path]) => path.endsWith('.kicad_sym'))
        const tree = SExpressionParser.parse(new TextDecoder().decode(library))
        return {
            models: files
                .filter(([path]) => /^models\/.*\.step$/u.test(path))
                .map(([, bytes]) => FakeStepWorker.heightOf(bytes)),
            symbol: SExpressionTree.children(tree, 'symbol')[0][1]
        }
    }

    /**
     * Returns the id of the document that was opened last under a name.
     * @param {string} name End of its path.
     * @returns {string}
     */
    #documentId(name) {
        return this.snapshot.documents.findLast(({ documentModel }) =>
            EcadDocumentType.fileName(documentModel).endsWith(name)
        ).id
    }

    /**
     * Stands in for the page. It keeps what the app binds to the controls.
     * @returns {object}
     */
    #view() {
        const own = {
            downloadBytes: (_name, bytes) => {
                this.#download = bytes
            },
            setStatus: (status) => {
                this.#status = status
            },
            hasLocaleSelect: () => false
        }
        return new Proxy(own, {
            get: (_view, name) =>
                own[name] ||
                (String(name).startsWith('bind')
                    ? (input) => {
                          this.#inputs[name] = input
                      }
                    : () => {})
        })
    }

    /**
     * Builds a file the way the browser hands it over.
     * @param {string} path Path in the opened folder.
     * @param {string | Uint8Array | ArrayBuffer} content Content.
     * @returns {File}
     */
    static #file(path, content) {
        return Object.defineProperty(
            new File([content], path.split('/').at(-1)),
            'webkitRelativePath',
            { value: path.includes('/') ? path : '' }
        )
    }
}
