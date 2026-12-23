import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'

/**
 * View fake that hands the bound callbacks to the test.
 */
class FakeView {
    /** @type {{ [name: string]: (value?: any) => any }} */
    #callbacks = {}

    /**
     * @param {(files: File[]) => Promise<void>} callback File callback.
     * @returns {void}
     */
    bindFileSelection(callback) {
        this.#callbacks.files = callback
    }

    /**
     * @returns {void}
     */
    bindDrop() {}

    /**
     * @param {(viewName: string) => void} callback View callback.
     * @returns {void}
     */
    bindViewChange(callback) {
        this.#callbacks.view = callback
    }

    /**
     * @param {(demoId: string) => Promise<void>} callback Demo callback.
     * @returns {void}
     */
    bindDemoSelection(callback) {
        this.#callbacks.demo = callback
    }

    /**
     * @param {() => void} callback Home callback.
     * @returns {void}
     */
    bindHomeNavigation(callback) {
        this.#callbacks.home = callback
    }

    /**
     * @param {(url: string) => Promise<void>} callback Git URL callback.
     * @returns {void}
     */
    bindGitHubOpen(callback) {
        this.#callbacks.gitHub = callback
    }

    /**
     * @returns {boolean}
     */
    hasLocaleSelect() {
        return false
    }

    /**
     * @returns {void}
     */
    setStatus() {}

    /**
     * @returns {void}
     */
    render() {}

    /**
     * Acts like one user input.
     * @param {'files' | 'view' | 'demo' | 'home' | 'gitHub'} name Input name.
     * @param {any} [value] Input value.
     * @returns {any}
     */
    use(name, value) {
        return this.#callbacks[name](value)
    }
}

/**
 * Parser double whose results arrive when the test releases them.
 */
class HeldParser {
    /** @type {((result: object) => void)[]} */
    #waiting = []

    /** @type {(() => void)[]} */
    #arrivals = []

    /**
     * @returns {Promise<object>}
     */
    parseEntries() {
        return new Promise((resolve) => {
            this.#waiting.push(resolve)
            this.#arrivals.shift()?.()
        })
    }

    /**
     * Waits until one more parse request is pending.
     * @returns {Promise<void>}
     */
    arrival() {
        return new Promise((resolve) => this.#arrivals.push(resolve))
    }

    /**
     * Answers the oldest pending request.
     * @param {object[]} documents Parsed documents.
     * @returns {void}
     */
    release(documents) {
        this.#waiting.shift()({ documents, assets: [], diagnostics: [] })
    }
}

/**
 * Builds a sheet stub.
 * @returns {object}
 */
function createSheet() {
    return {
        fileName: 'sheet.kicad_sch',
        sourceFormat: 'kicad',
        kind: 'schematic',
        diagnostics: [],
        schematic: {
            sheet: { width: 200, height: 100 },
            lines: [],
            texts: [],
            components: [],
            pins: [],
            ports: [],
            crosses: []
        },
        bom: []
    }
}

/**
 * Builds a board stub.
 * @returns {object}
 */
function createBoard() {
    return {
        fileName: 'board.kicad_pcb',
        sourceFormat: 'kicad',
        kind: 'pcb',
        diagnostics: [],
        pcb: { boardOutline: { widthMil: 1000, heightMil: 500 } },
        bom: []
    }
}

/**
 * Starts a controller whose parser waits for the test.
 * @param {object} [dependencies] Further controller dependencies.
 * @returns {Promise<{ state: AppState, view: FakeView, parser: HeldParser }>}
 */
async function startController(dependencies = {}) {
    const state = new AppState({ activeView: 'schematic', documents: [] })
    const view = new FakeView()
    const parser = new HeldParser()
    const controller = new AppController({
        state,
        view,
        parser,
        analytics: { track() {} },
        ...dependencies
    })
    await controller.init()
    return { state, view, parser }
}

/**
 * Starts one load and returns when its parse request is pending.
 * @param {{ view: FakeView, parser: HeldParser }} session Running session.
 * @param {'files' | 'demo' | 'gitHub'} input Kind of the load.
 * @returns {Promise<{ done: Promise<void> }>}
 */
async function startLoad({ view, parser }, input = 'files') {
    const values = {
        files: [
            {
                name: 'board.kicad_pcb',
                arrayBuffer: async () => new ArrayBuffer(8)
            }
        ],
        demo: 'kicad',
        gitHub: 'https://example.test/board.kicad_pcb'
    }
    const arrival = parser.arrival()
    const done = view.use(input, values[input])
    await arrival
    return { done }
}

/** Stand-ins for the network of samples and Git URLs. */
const REMOTE_SOURCES = {
    fetcher: async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8)
    }),
    githubSourceLoader: {
        loadUrl: async () => ({
            formatFamily: 'kicad',
            entries: [{ name: 'board.kicad_pcb', buffer: new ArrayBuffer(8) }]
        })
    }
}

for (const input of ['files', 'demo', 'gitHub']) {
    test(`a view chosen while a load runs stays open: ${input}`, async () => {
        const session = await startController(REMOTE_SOURCES)
        const load = await startLoad(session, input)

        session.view.use('view', '3d')
        session.parser.release([createBoard()])
        await load.done

        const snapshot = session.state.getSnapshot()
        assert.equal(snapshot.activeView, '3d')
        assert.equal(snapshot.documentModel.fileName, 'board.kicad_pcb')
    })
}

test('the last view chosen while a file loads counts', async () => {
    const session = await startController()
    const load = await startLoad(session)

    session.view.use('view', '3d')
    session.view.use('view', 'bom')
    session.parser.release([createBoard()])
    await load.done

    assert.equal(session.state.getSnapshot().activeView, 'bom')
})

test('a chosen view opens the loaded document that has it', async () => {
    const session = await startController()
    const load = await startLoad(session)

    session.view.use('view', 'schematic')
    session.parser.release([createSheet(), createBoard()])
    await load.done

    const snapshot = session.state.getSnapshot()
    assert.equal(snapshot.activeView, 'schematic')
    assert.equal(snapshot.documentModel.fileName, 'sheet.kicad_sch')
})

test('a chosen view that no loaded document has gives way', async () => {
    const session = await startController()
    const load = await startLoad(session)

    session.view.use('view', '3d')
    session.parser.release([createSheet()])
    await load.done

    assert.equal(session.state.getSnapshot().activeView, 'schematic')
})

test('a view chosen before the load does not count', async () => {
    const session = await startController()

    session.view.use('view', '3d')
    const load = await startLoad(session)
    session.parser.release([createBoard()])
    await load.done

    assert.equal(session.state.getSnapshot().activeView, 'pcb')
})

test('a chosen view stays when a second load of the same time ends', async () => {
    const session = await startController()
    const first = await startLoad(session)
    const second = await startLoad(session)

    session.view.use('view', '3d')
    session.parser.release([createBoard()])
    await first.done
    session.parser.release([createBoard()])
    await second.done

    assert.equal(session.state.getSnapshot().activeView, '3d')
})

test('going home while a file loads forgets the chosen view', async () => {
    const session = await startController()
    const load = await startLoad(session)

    session.view.use('view', '3d')
    session.view.use('home')
    session.parser.release([createBoard()])
    await load.done

    assert.equal(session.state.getSnapshot().activeView, 'pcb')
})

test('a chosen view wins over the view of the opened link', async () => {
    const state = new AppState({ activeView: 'schematic', documents: [] })
    const view = new FakeView()
    const parser = new HeldParser()
    const arrival = parser.arrival()
    const controller = new AppController({
        state,
        view,
        parser,
        analytics: { track() {} },
        ...REMOTE_SOURCES,
        startupSource: { type: 'demo', id: 'kicad', view: 'pcb' }
    })
    const started = controller.init()
    await arrival

    view.use('view', '3d')
    parser.release([createBoard()])
    await started

    assert.equal(state.getSnapshot().activeView, '3d')
})
