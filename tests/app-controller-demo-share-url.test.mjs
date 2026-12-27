import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { DemoProjectRegistry } from '../src/DemoProjectRegistry.mjs'
import { StartupSourceResolver } from '../src/StartupSourceResolver.mjs'

/**
 * Minimal view fake for demo URL controller tests.
 */
class DemoUrlView {
    /** @type {((demoId: string) => void | Promise<void>) | null} */
    #demoSelectionCallback

    constructor() {
        this.#demoSelectionCallback = null
    }

    /** @param {() => void} _callback @returns {void} */
    bindFileSelection(_callback) {}

    /** @param {() => void} _callback @returns {void} */
    bindDrop(_callback) {}

    /** @param {() => void} _callback @returns {void} */
    bindViewChange(_callback) {}

    /** @param {(demoId: string) => void | Promise<void>} callback @returns {void} */
    bindDemoSelection(callback) {
        this.#demoSelectionCallback = callback
    }

    /** @param {() => void} _callback @returns {void} */
    bindLocalOpen(_callback) {}

    /** @param {() => void} _callback @returns {void} */
    bindGitHubOpen(_callback) {}

    /** @param {() => void} _callback @returns {void} */
    bindPcbStylerClick(_callback) {}

    /** @param {string} _url @param {string} _mode @returns {void} */
    setPcbStylerLink(_url, _mode) {}

    /** @returns {boolean} */
    hasLocaleSelect() {
        return false
    }

    /** @param {string} _status @returns {void} */
    setStatus(_status) {}

    /** @param {object} _snapshot @returns {void} */
    render(_snapshot) {}

    /**
     * Runs the registered demo selection callback.
     * @param {string} demoId Demo id.
     * @returns {Promise<void>}
     */
    async chooseDemo(demoId) {
        await this.#demoSelectionCallback?.(demoId)
    }
}

/**
 * Parser double returning a fixed project batch.
 */
class DemoBatchParser {
    /**
     * Parses demo entries into a schematic and PCB document.
     * @param {{ name: string, buffer: ArrayBuffer }[]} _entries Parser entries.
     * @returns {{ documents: object[], assets: object[] }}
     */
    parseEntries(_entries) {
        return {
            documents: [
                createSchematicDocument('RP2040_minimal.kicad_sch'),
                createPcbDocument('RP2040_minimal.kicad_pcb')
            ],
            assets: []
        }
    }
}

/**
 * Analytics double that ignores tracked events.
 */
class NoopAnalytics {
    /** @param {string} _name @param {object} [_properties] @returns {void} */
    track(_name, _properties = {}) {}
}

/**
 * Builds a schematic document stub.
 * @param {string} fileName File name.
 * @returns {object}
 */
function createSchematicDocument(fileName) {
    return {
        fileName,
        kind: 'schematic',
        diagnostics: [],
        schematic: { lines: [], texts: [], components: [], pins: [] },
        bom: []
    }
}

/**
 * Builds a PCB document stub.
 * @param {string} fileName File name.
 * @returns {object}
 */
function createPcbDocument(fileName) {
    return {
        fileName,
        kind: 'pcb',
        diagnostics: [],
        pcb: {
            boardOutline: { widthMil: 1000, heightMil: 500 },
            layers: [],
            components: []
        },
        bom: []
    }
}

/**
 * Verifies user-selected demo loads write a URL that can reload the same
 * bundled source instead of falling back to landing preview parsing.
 */
test('AppController writes user-selected bundled demos into the share URL', async () => {
    const originalHistory = globalThis.history
    const originalLocation = globalThis.location
    const replaceCalls = []

    try {
        Object.defineProperty(globalThis, 'history', {
            configurable: true,
            value: {
                state: { active: true },
                replaceState(...args) {
                    replaceCalls.push(args)
                }
            }
        })
        Object.defineProperty(globalThis, 'location', {
            configurable: true,
            value: {
                href: 'https://ecadforge.app/?view=3d&document=RP2040_minimal.kicad_pcb&reload=1.5.43'
            }
        })

        const view = new DemoUrlView()
        const controller = new AppController({
            state: new AppState(),
            view,
            parser: new DemoBatchParser(),
            analytics: new NoopAnalytics(),
            fetcher: async () => new Response('demo', { status: 200 })
        })

        await controller.init()
        await view.chooseDemo('kicad')

        assert.equal(replaceCalls.length, 1)
        const writtenUrl = new URL(replaceCalls[0][2])
        assert.equal(writtenUrl.pathname, '/')
        assert.equal(writtenUrl.searchParams.get('demo'), 'kicad')
        assert.equal(writtenUrl.searchParams.get('view'), 'pcb')
        assert.equal(
            writtenUrl.searchParams.get('document'),
            'RP2040_minimal.kicad_pcb'
        )
        assert.equal(writtenUrl.searchParams.get('reload'), '1.5.43')
    } finally {
        restoreGlobalProperty('history', originalHistory)
        restoreGlobalProperty('location', originalLocation)
    }
})

for (const [id, view] of [
    ['altium', 'schematic'],
    ['kicad', 'schematic'],
    ['altium', 'pcb'],
    ['kicad', 'pcb']
]) {
    test(`the ${id} demo shows the ${view} view while other files download`, async (t) => {
        const { files } = DemoProjectRegistry.get(id)
        const sheet = files.find(({ name }) =>
            /\.(schdoc|kicad_sch)$/iu.test(name)
        )
        const board = files.find(({ name }) =>
            /\.(pcbdoc|kicad_pcb)$/iu.test(name)
        )
        const [requested, other] =
            view === 'pcb' ? [board, sheet] : [sheet, board]
        const context = files.filter(({ name }) => name.endsWith('.kicad_pro'))
        const models = files.filter(({ role }) => role === 'models')
        const requests = []
        const batches = []
        const state = new AppState()
        let release
        const pending = new Promise((resolve) => {
            release = resolve
        })
        const controller = new AppController({
            state,
            view: new DemoUrlView(),
            analytics: new NoopAnalytics(),
            startupSource: StartupSourceResolver.resolve(
                `https://example.test/?demo=${id}&view=${view}`
            ),
            /** @param {string} url Requested demo file. */
            async fetcher(url) {
                requests.push(url)
                if (
                    url === other.path ||
                    models.some((file) => file.path === url)
                ) {
                    await pending
                }
                return new Response('demo')
            },
            parser: {
                /** @param {{ name: string }[]} entries Downloaded files. */
                parseEntries(entries) {
                    const names = entries.map(({ name }) => name)
                    batches.push(names)
                    const documents = []
                    if (names.includes(sheet.name)) {
                        documents.push(createSchematicDocument(sheet.name))
                    }
                    if (names.includes(board.name)) {
                        documents.push(createPcbDocument(board.name))
                    }
                    return { documents, assets: [] }
                }
            }
        })
        t.after(() => {
            controller.dispose()
            release()
        })

        const startup = controller.init()
        // The other view and any archived models still have a pending response.
        await new Promise((resolve) => setImmediate(resolve))
        const first = state.getSnapshot()
        assert.equal(first.activeView, view)
        assert.equal(first.activeFileName, requested.name)
        assert.equal(first.parseStatus, 'ready')
        assert.match(first.statusMessage, /sample project is parsed locally/i)
        assert.deepEqual(batches, [
            [...context, requested].map((file) => file.name)
        ])
        assert.ok(requests.includes(other.path))

        const finished = new Promise((resolve) => {
            state.subscribe((snapshot) => {
                if (snapshot.documents.length === 2) resolve(snapshot)
            })
        })
        release()
        await startup
        const last = await finished
        assert.equal(last.activeDocumentId, first.activeDocumentId)
        assert.equal(last.activeView, view)
        assert.equal(last.parseStatus, 'ready')
        assert.equal(last.statusMessage, first.statusMessage)
        assert.equal(last.documents[1].documentModel.fileName, other.name)
        assert.equal(last.documents[1].opening, first.documents[0].opening)
        assert.equal(batches.length, 2)
        assert.deepEqual(
            batches[1].sort(),
            [...context, other, ...models].map((file) => file.name).sort()
        )
        assert.deepEqual(requests.sort(), files.map((file) => file.path).sort())
    })
}

/**
 * Restores or deletes a patched global property.
 * @param {string} propertyName Global property name.
 * @param {unknown} originalValue Original property value.
 * @returns {void}
 */
function restoreGlobalProperty(propertyName, originalValue) {
    if (originalValue === undefined) {
        delete globalThis[propertyName]
        return
    }

    Object.defineProperty(globalThis, propertyName, {
        configurable: true,
        value: originalValue
    })
}
