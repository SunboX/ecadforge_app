import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { EcadRendererService } from '../src/core/ecad/EcadRendererService.mjs'
import { PcbViewRenderer } from '../src/ui/PcbViewRenderer.mjs'
import { FakeEarlyDrawing } from './helpers/FakeEarlyDrawing.mjs'
import { FakeParserWorker } from './helpers/FakeParserWorker.mjs'
import { FakeViewerPage } from './helpers/FakeViewerPage.mjs'

const BOARD = 'board.kicad_pcb'
const SHEET = 'sheet.kicad_sch'
const CONTENTS = {
    [BOARD]: FakeViewerPage.BOARD,
    [SHEET]: FakeViewerPage.SHEET
}
const BYTES = async () => new ArrayBuffer(8)

/** Stand-ins for the network of samples and Git URLs. */
const REMOTE_SOURCES = {
    fetcher: async () => ({ ok: true, arrayBuffer: BYTES }),
    githubSourceLoader: {
        loadUrl: async () => ({
            formatFamily: 'kicad',
            entries: [{ name: BOARD, buffer: await BYTES() }]
        })
    }
}

/**
 * View fake that records what the page would show.
 */
class RecordingView {
    /** @type {{ [name: string]: (value?: any) => any }} */
    #callbacks = {}

    /** @type {{ view: string, drawing: string, status: string, file: string }[]} */
    shown = []

    /**
     * @param {(files: object[]) => Promise<void>} callback File callback.
     * @returns {void}
     */
    bindFileSelection(callback) {
        this.#callbacks.files = callback
    }

    /** @returns {void} */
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

    /** @returns {boolean} */
    hasLocaleSelect() {
        return false
    }

    /** @returns {void} */
    setStatus() {}

    /**
     * @param {object} snapshot App state snapshot.
     * @returns {void}
     */
    render({ activeView, earlyDrawing, parseStatus, documentModel }) {
        this.shown.push({
            view: activeView,
            drawing: earlyDrawing?.view || '',
            status: parseStatus,
            file: documentModel?.source.fileName || ''
        })
    }

    /**
     * Acts like one user input.
     * @param {'files' | 'view' | 'demo' | 'home'} name Input name.
     * @param {any} [value] Input value.
     * @returns {any}
     */
    use(name, value) {
        return this.#callbacks[name](value)
    }
}

/**
 * Starts a controller whose worker waits for the test.
 * @param {object} [dependencies] Further controller dependencies.
 * @returns {Promise<{ state: AppState, view: RecordingView, worker: FakeParserWorker, open: (...fileNames: string[]) => Promise<{ done: Promise<void> }> }>}
 */
const startController = async (dependencies = {}) => {
    const state = new AppState({ activeView: 'schematic', documents: [] })
    const view = new RecordingView()
    const worker = new FakeParserWorker()
    const controller = new AppController({
        state,
        view,
        workerFactory: () => worker,
        analytics: { track() {} },
        ...REMOTE_SOURCES,
        ...dependencies
    })
    void controller.init()
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
    await settle()
    return {
        state,
        view,
        worker,
        open: async (...fileNames) => {
            const done = view.use(
                'files',
                fileNames.map((name) => ({ name, arrayBuffer: BYTES }))
            )
            await settle()
            return { done }
        }
    }
}

/**
 * Reads what the worker answers for some files.
 * @param {...string} fileNames Files of the load.
 * @returns {Promise<{ drawing: object, documents: object[] }>}
 */
const readFiles = async (...fileNames) => {
    const { drawings, documents } = await FakeEarlyDrawing.read(
        Object.fromEntries(fileNames.map((name) => [name, CONTENTS[name]]))
    )
    return { drawing: drawings[0], documents }
}

test('a load shows its first drawing until the document is complete', async (t) => {
    const { state, view, worker, open } = await startController()
    const { drawing, documents } = await readFiles(BOARD)
    const load = await open(BOARD)
    assert.deepEqual(worker.messages[0].firstDrawing, {
        activeView: 'schematic',
        adoptPreferredView: true,
        chosenView: '',
        preferredView: '',
        preferredDocument: ''
    })

    worker.answer('parser:drawing', { drawing })
    const during = state.getSnapshot()
    assert.equal(during.activeView, 'pcb')
    assert.equal(during.earlyDrawing.view, 'pcb')
    assert.equal(during.parseStatus, 'loading')
    assert.equal(during.documentModel, null)

    worker.answer('parser:success', { documents })
    await load.done
    const after = state.getSnapshot()
    assert.equal(after.activeView, 'pcb')
    assert.equal(after.earlyDrawing, null)
    assert.equal(after.documentModel.source.fileName, BOARD)

    // The board is not drawn a second time.
    const render = t.mock.method(EcadRendererService, 'renderPcb')
    const shown = PcbViewRenderer.prepare(after.documentModel, 'top')
    assert.equal(shown.drawing.markup, drawing.markup)
    assert.equal(render.mock.callCount(), 0)

    // The page never leaves the board on the way.
    const first = view.shown.findIndex((state) => state.drawing)
    assert.ok(view.shown.slice(first).every((state) => state.view === 'pcb'))
    assert.ok(
        view.shown.slice(first).every((state) => state.drawing || state.file)
    )
})

test('a load that fails takes its first drawing back at once', async () => {
    const { state, view, worker, open } = await startController()
    const { drawing } = await readFiles(BOARD)
    const load = await open(BOARD)
    worker.answer('parser:drawing', { drawing })
    const before = view.shown.length

    worker.answer('parser:error', { message: 'Broken file' })
    await load.done

    assert.deepEqual(view.shown.slice(before), [
        { view: 'schematic', drawing: '', status: 'error', file: '' }
    ])
    assert.equal(state.getSnapshot().earlyDrawing, null)

    // The next load starts from the beginning.
    const next = await open(BOARD)
    worker.answer('parser:drawing', { drawing })
    assert.equal(state.getSnapshot().earlyDrawing.view, 'pcb')
    worker.answer('parser:error', { message: 'Broken file' })
    await next.done
})

test('a view chosen while a file loads wins over its first drawing', async () => {
    const { state, view, worker, open } = await startController()
    const { drawing, documents } = await readFiles(BOARD)

    // Chosen before the drawing arrives.
    const first = await open(BOARD)
    view.use('view', 'bom')
    worker.answer('parser:drawing', { drawing })
    assert.equal(state.getSnapshot().earlyDrawing, null)
    assert.equal(state.getSnapshot().activeView, 'bom')
    worker.answer('parser:success', { documents })
    await first.done
    assert.equal(state.getSnapshot().activeView, 'bom')

    // Chosen while the page shows the drawing.
    view.use('home')
    const second = await open(BOARD)
    worker.answer('parser:drawing', { drawing })
    view.use('view', 'bom')
    assert.equal(state.getSnapshot().activeView, 'bom')
    worker.answer('parser:error', { message: 'Broken file' })
    await second.done
    assert.equal(state.getSnapshot().activeView, 'bom')
    assert.equal(state.getSnapshot().earlyDrawing, null)
})

test('a view chosen before the worker starts decides what it draws', async () => {
    const { view, worker, open } = await startController()
    let release
    const file = {
        name: BOARD,
        arrayBuffer: () =>
            new Promise((resolve) => {
                release = () => resolve(new ArrayBuffer(8))
            })
    }

    const done = view.use('files', [file])
    await new Promise((resolve) => setTimeout(resolve, 0))
    view.use('view', '3d')
    release()
    await new Promise((resolve) => setTimeout(resolve, 0))

    assert.equal(worker.messages[0].firstDrawing.chosenView, '3d')
    worker.answer('parser:error', { message: 'Broken file' })
    await done
})

test('an open document stays in view until the next one is complete', async (t) => {
    const { state, view, worker, open } = await startController()
    const board = await readFiles(BOARD)
    const first = await open(BOARD)
    worker.answer('parser:success', { documents: board.documents })
    await first.done
    const before = view.shown.length

    const second = await open(BOARD)
    assert.deepEqual(worker.messages[1].firstDrawing, {
        activeView: 'pcb',
        adoptPreferredView: false,
        chosenView: '',
        preferredView: '',
        preferredDocument: ''
    })
    worker.answer('parser:drawing', { drawing: board.drawing })
    worker.answer('parser:success', { documents: board.documents })
    await second.done

    assert.ok(view.shown.slice(before).every((state) => !state.drawing))
    const { documents, documentModel } = state.getSnapshot()
    assert.equal(documents.length, 2)
    assert.equal(documentModel, documents[1].documentModel)
    // Its drawing is there all the same.
    const render = t.mock.method(EcadRendererService, 'renderPcb')
    PcbViewRenderer.prepare(documentModel, 'top')
    assert.equal(render.mock.callCount(), 0)
})

test('only one of several loads shows its first drawing', async () => {
    const { state, worker, open } = await startController()
    const board = await readFiles(BOARD)
    const sheet = await readFiles(SHEET)
    const first = await open(BOARD)
    const second = await open(SHEET)

    worker.answer('parser:drawing', { drawing: board.drawing }, 0)
    const { earlyDrawing } = state.getSnapshot()
    worker.answer('parser:drawing', { drawing: sheet.drawing }, 1)
    assert.equal(state.getSnapshot().earlyDrawing, earlyDrawing)

    // The other load ends first and leaves the drawing alone.
    worker.answer('parser:error', { message: 'Broken file' }, 1)
    await second.done
    assert.equal(state.getSnapshot().earlyDrawing, earlyDrawing)
    assert.equal(state.getSnapshot().activeView, 'pcb')

    worker.answer('parser:success', { documents: board.documents }, 0)
    await first.done
    assert.equal(state.getSnapshot().earlyDrawing, null)
    assert.equal(state.getSnapshot().activeView, 'pcb')
})

test('going home while a file loads ends its first drawing', async () => {
    const { state, view, worker, open } = await startController()
    const { drawing } = await readFiles(BOARD)
    const load = await open(BOARD)
    worker.answer('parser:drawing', { drawing })

    view.use('home')
    assert.equal(state.getSnapshot().earlyDrawing, null)
    assert.equal(state.getSnapshot().activeView, 'schematic')

    // A drawing that comes later has no place either.
    worker.answer('parser:drawing', { drawing })
    assert.equal(state.getSnapshot().earlyDrawing, null)
    worker.answer('parser:error', { message: 'Broken file' })
    await load.done
})

test('links and samples name the view and the document they ask for', async () => {
    for (const startupSource of [
        { type: 'demo', id: 'kicad', view: 'pcb', document: BOARD },
        {
            type: 'url',
            url: 'https://example.test/' + BOARD,
            view: 'pcb',
            document: BOARD
        }
    ]) {
        const { worker } = await startController({ startupSource })

        assert.deepEqual(worker.messages[0].firstDrawing, {
            activeView: 'schematic',
            adoptPreferredView: true,
            chosenView: '',
            preferredView: 'pcb',
            preferredDocument: BOARD
        })
    }
})
