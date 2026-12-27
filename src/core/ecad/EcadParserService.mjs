import { EcadProjectProgress } from './EcadProjectProgress.mjs'
import { Parser as AltiumParser } from 'altium-toolkit/parser'
import { ProjectLoader as AltiumProjectLoader } from 'altium-toolkit/project'
import { Parser as CircuitJsonParser } from 'circuitjson-toolkit/parser'
import { ProjectLoader as CircuitJsonProjectLoader } from 'circuitjson-toolkit/project'
import { Parser as GerberParser } from 'gerber-toolkit/parser'
import { ProjectLoader as GerberProjectLoader } from 'gerber-toolkit/project'
import { Parser as KicadParser } from 'kicad-toolkit/parser'
import { ProjectLoader as KicadProjectLoader } from 'kicad-toolkit/project'
import { EcadFirstDocument } from './EcadFirstDocument.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadParseFailures } from './EcadParseFailures.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'
import { EcadProjectRouter } from './EcadProjectRouter.mjs'

/**
 * Dispatches ECAD source entries to the owned format toolkits.
 */
export class EcadParserService {
    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #altiumParser

    /** @type {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean, loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #altiumProjectLoader

    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #kicadParser

    /** @type {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean, loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #kicadProjectLoader

    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #circuitJsonParser

    /** @type {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #circuitJsonProjectLoader

    /** @type {{ supports: (input: { fileName: string, data: ArrayBuffer }) => boolean, parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #gerberParser

    /** @type {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean, loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #gerberProjectLoader

    /**
     * @param {{ altiumParser?: any, altiumProjectLoader?: any, kicadParser?: any, kicadProjectLoader?: any, circuitJsonParser?: any, circuitJsonProjectLoader?: any, gerberParser?: any, gerberProjectLoader?: any }} [dependencies]
     */
    constructor(dependencies = {}) {
        this.#altiumParser = dependencies.altiumParser || AltiumParser
        this.#altiumProjectLoader =
            dependencies.altiumProjectLoader || AltiumProjectLoader
        this.#kicadParser = dependencies.kicadParser || KicadParser
        this.#kicadProjectLoader =
            dependencies.kicadProjectLoader || KicadProjectLoader
        this.#circuitJsonParser =
            dependencies.circuitJsonParser || CircuitJsonParser
        this.#circuitJsonProjectLoader =
            dependencies.circuitJsonProjectLoader || CircuitJsonProjectLoader
        this.#gerberParser = dependencies.gerberParser || GerberParser
        this.#gerberProjectLoader =
            dependencies.gerberProjectLoader || GerberProjectLoader
    }

    /**
     * Parses one file buffer. An archive can hold several documents, so only
     * a batch opens it.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @returns {object}
     */
    parseArrayBuffer(fileName, buffer) {
        const role = EcadFormatRegistry.resolveNativeRole(fileName)
        if (!role || role.sourceFormat === 'archive') {
            throw new Error('Unsupported ECAD file type: ' + fileName)
        }

        if (role.sourceFormat === 'kicad') {
            return this.#parse(this.#kicadParser, fileName, buffer, {
                extensions: ['kicad.view-model'],
                decodeAssets: 'full'
            })
        }

        if (role.sourceFormat === 'circuitjson') {
            return this.#parseCircuitJsonArrayBuffer(fileName, buffer)
        }

        if (role.sourceFormat === 'gerber') {
            return this.#parse(this.#gerberParser, fileName, buffer)
        }

        return this.#parse(this.#altiumParser, fileName, buffer, {
            extensions: ['altium.view-model'],
            decodeAssets: 'full'
        })
    }

    /**
     * Parses a selected batch of source entries.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {{ worker?: boolean | 'auto', transferResult?: boolean, onProgress?: (row: import('./EcadProjectProgress.mjs').LoadRow) => void, firstDocument?: { select: (outlines: object[]) => string, onNativeModel: (native: object, fileName: string) => void } }} [options] Toolkit execution options. A caller that sends the result to another context at once sets `transferResult`, so that only the receiver seals the source data. A viewer gets the native model of one document early through `firstDocument`: `select` returns the file name of one of the outlined documents, and `onNativeModel` receives its model.
     * @returns {Promise<{ documents: object[], diagnostics: object[], assets: object[], project: object | null }>}
     */
    async parseEntries(entries, options = {}) {
        const workerMode = EcadParserService.#resolveWorkerMode(options.worker)
        const transfer =
            options.transferResult === true ? { transferResult: true } : {}
        const { projects, diagnostics: unroutedFiles } =
            EcadProjectRouter.route(this.#normalizeEntries(entries), {
                altium: this.#altiumProjectLoader,
                gerber: this.#gerberProjectLoader,
                kicad: this.#kicadProjectLoader
            })
        const progress =
            options.onProgress &&
            new EcadProjectProgress(projects, options.onProgress)
        const viewerOptions = EcadFirstDocument.loaderOptions(
            progress
                ? progress.follow(options.firstDocument)
                : options.firstDocument,
            projects
        )
        const documents = []
        const diagnostics = []
        const assets = []
        let project = null

        const groups = [
            [
                'altium',
                this.#altiumProjectLoader,
                'Altium project',
                {
                    extensions: ['altium.view-model'],
                    decodeAssets: 'full',
                    ...transfer,
                    ...viewerOptions.altium
                }
            ],
            [
                'circuitjson',
                this.#circuitJsonProjectLoader,
                'CircuitJSON project',
                { decodeAssets: 'full' }
            ],
            [
                'gerber',
                this.#gerberProjectLoader,
                'Gerber fabrication package',
                { extensions: ['gerber.native-model'] }
            ],
            [
                'kicad',
                this.#kicadProjectLoader,
                'KiCad project',
                {
                    extensions: ['kicad.view-model'],
                    decodeAssets: 'full',
                    ...transfer,
                    ...viewerOptions.kicad
                }
            ]
        ]
        const loadedGroups = await Promise.all(
            groups
                .filter(([format]) => projects[format].length)
                .map(async ([format, loader, label, loaderOptions]) => {
                    const group = await this.#loadProjectEntries(
                        loader,
                        projects[format],
                        label,
                        {
                            ...loaderOptions,
                            worker: workerMode,
                            ...(progress && {
                                documentProgress: true,
                                onProgress: (row) =>
                                    progress.update(format, row)
                            })
                        }
                    )
                    progress?.finish(format)
                    return group
                })
        )
        for (const loaded of loadedGroups) {
            if (loaded.failures) {
                diagnostics.push(...loaded.failures)
                continue
            }
            const result = loaded.result
            const groupDocuments =
                EcadParserService.#documentsFromResult(result)
            documents.push(...groupDocuments)
            diagnostics.push(
                ...EcadParseFailures.fromResult(
                    loaded.fileNames,
                    result,
                    groupDocuments
                )
            )
            assets.push(...(result.assets || []))
            project = result.project || project
        }
        diagnostics.push(...unroutedFiles)

        if (!documents.length && diagnostics.length) {
            // Every file that did not open is named, not only the first.
            const failures = EcadParseFailures.of(diagnostics)
            throw new Error(
                failures.length
                    ? EcadParseFailures.describe(failures)
                    : diagnostics[0].message
            )
        }

        const uniqueAssets = EcadParserService.#uniqueAssets(assets, documents)
        progress?.complete(documents)

        return { documents, diagnostics, assets: uniqueAssets, project }
    }

    /**
     * Loads one normalized source group through the shared project contract.
     * @param {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[]) => Promise<object> }} loader Common project loader.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries App entries.
     * @param {string} label Fallback diagnostic source.
     * @param {object} options Common project-loader options.
     * @returns {Promise<{ result: object | null, failures: object[] | null, fileNames: string[] }>} Load attempt with the files that did not open when nothing did.
     */
    async #loadProjectEntries(loader, entries, label, options) {
        const fileNames = entries.map((entry) => entry.name)
        try {
            return {
                result: await loader.loadAsync(
                    EcadParserService.#projectEntries(entries),
                    options
                ),
                failures: null,
                fileNames
            }
        } catch (error) {
            return {
                result: null,
                failures: EcadParseFailures.fromError(fileNames, label, error),
                fileNames
            }
        }
    }

    /**
     * Parses one standalone CircuitJSON source buffer.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer | Uint8Array} buffer Source bytes.
     * @returns {object[]}
     */
    #parseCircuitJsonArrayBuffer(fileName, buffer) {
        return this.#parse(this.#circuitJsonParser, fileName, buffer)
    }

    /**
     * Parses one file through the shared toolkit parser contract.
     * @param {{ parse: (input: { fileName: string, data: ArrayBuffer }, options?: object) => object }} parser Common parser.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @param {object} [options] Common parser options.
     * @returns {object} Canonical document envelope.
     */
    #parse(parser, fileName, buffer, options = {}) {
        return parser.parse({ fileName, data: buffer }, options)
    }

    /**
     * Parses a selected batch through the default parser service.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {Parameters<EcadParserService['parseEntries']>[1]} [options] Options of the parse.
     * @returns {Promise<{ documents: object[], diagnostics: object[], assets: object[], project: object | null }>}
     */
    static parseEntries(entries, options = {}) {
        return EcadParserService.#defaultService().parseEntries(
            entries,
            options
        )
    }

    /**
     * Parses one file through the default parser service.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @returns {object}
     */
    static parseArrayBuffer(fileName, buffer) {
        return EcadParserService.#defaultService().parseArrayBuffer(
            fileName,
            buffer
        )
    }

    /**
     * Normalizes the common toolkit worker option. Direct callers retain auto
     * mode while an existing outer worker can explicitly disable nesting.
     * @param {unknown} worker Worker option candidate.
     * @returns {boolean | 'auto'}
     * @throws {TypeError} When the option is not part of the common toolkit contract.
     */
    static #resolveWorkerMode(worker) {
        if (worker === undefined) return 'auto'
        if (worker === true || worker === false || worker === 'auto') {
            return worker
        }
        throw new TypeError("worker must be true, false, or 'auto'.")
    }

    /**
     * Returns a lazily-created default service.
     * @returns {EcadParserService}
     */
    static #defaultService() {
        if (!globalThis.__ecadForgeParserService) {
            globalThis.__ecadForgeParserService = new EcadParserService()
        }

        return globalThis.__ecadForgeParserService
    }

    /**
     * Normalizes raw parser entries and attaches file-role metadata.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @returns {{ name: string, buffer: ArrayBuffer, role: { sourceFormat: string, fileType: string } }[]}
     */
    #normalizeEntries(entries) {
        return (entries || [])
            .map((entry) => {
                const buffer = entry?.buffer
                return {
                    name: String(entry?.name || ''),
                    buffer,
                    role: this.#resolveParserRole(entry?.name, buffer)
                }
            })
            .filter(
                (entry) =>
                    entry.name &&
                    entry.buffer &&
                    entry.role &&
                    EcadProjectPath.isVisible(entry.name)
            )
    }

    /**
     * Converts app intake entries to the shared project-loader input shape.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries App entries.
     * @returns {{ name: string, data: ArrayBuffer }[]} Common project entries.
     */
    static #projectEntries(entries) {
        return entries.map((entry) => ({
            name: entry.name,
            data: entry.buffer
        }))
    }

    /**
     * Resolves parser roles, including companion assets that provide project
     * context during batch parsing.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes; fabrication files often have names of their own.
     * @returns {{ sourceFormat: string, fileType: string } | null}
     */
    #resolveParserRole(fileName, buffer) {
        const nativeRole = EcadFormatRegistry.resolveNativeRole(fileName)
        if (nativeRole) {
            return nativeRole
        }

        const companionFormat =
            EcadFormatRegistry.resolveCompanionFormat(fileName)
        if (companionFormat === 'altium-project') {
            return { sourceFormat: 'altium', fileType: 'prjpcb' }
        }

        if (
            companionFormat === 'kicad-library' ||
            companionFormat === 'kicad-worksheet'
        ) {
            return { sourceFormat: 'kicad', fileType: companionFormat }
        }

        if (EcadFormatRegistry.isModelFile(fileName)) {
            return { sourceFormat: 'companion', fileType: companionFormat }
        }

        if (this.#gerberParser.supports({ fileName, data: buffer })) {
            return { sourceFormat: 'gerber', fileType: 'fabrication-text' }
        }

        return null
    }

    /**
     * Resolves parsed documents from a toolkit result.
     * @param {object} result Parser result.
     * @returns {object[]}
     */
    static #documentsFromResult(result) {
        if (!Array.isArray(result?.documents)) return []
        // The toolkit also exposes each worksheet as a document. In the
        // viewer it belongs to its schematic and has no separate tab.
        return result.documents.filter(
            (document) => document?.source?.fileType !== 'kicad_wks'
        )
    }

    /**
     * Deduplicates canonical assets retained by overlapping project groups. A
     * companion without a source entry is an entry of its own. A file that
     * opened as a document of one group is no companion of the others.
     * @param {object[]} assets Canonical project assets.
     * @param {object[]} documents Documents of all groups.
     * @returns {object[]} Stable unique assets.
     */
    static #uniqueAssets(assets, documents) {
        const opened = new Set(
            documents
                .map((document) => document?.source?.fileName)
                .filter(Boolean)
                .map(EcadProjectPath.normalize)
        )
        const unique = new Map()
        for (const asset of assets) {
            if (opened.has(EcadProjectPath.normalize(asset?.name))) continue
            const key = [
                String(asset?.kind || ''),
                String(asset?.name || ''),
                String(asset?.source?.entryName || asset?.name || '')
            ].join('\u0000')
            const previous = unique.get(key)
            const previousHasPayload =
                previous?.data !== null && previous?.data !== undefined
            const nextHasPayload =
                asset?.data !== null && asset?.data !== undefined
            if (!previous || (!previousHasPayload && nextHasPayload)) {
                unique.set(key, asset)
            }
        }
        return [...unique.values()]
    }
}
