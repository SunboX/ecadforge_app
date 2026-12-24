import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../../src/AppController.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { EarlyDrawing } from '../../src/ui/EarlyDrawing.mjs'
import { FakeEarlyDrawing } from '../helpers/FakeEarlyDrawing.mjs'
import { FakeParserWorker } from '../helpers/FakeParserWorker.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const FILES = {
    pcb: { 'made/board.kicad_pcb': FakeViewerPage.BOARD },
    schematic: { 'made/sheet.kicad_sch': FakeViewerPage.SHEET }
}
const OPENED = 'document-0'

/**
 * Opens a page that shows the first drawing of a load.
 * @param {'pcb' | 'schematic'} view View of the drawing.
 * @param {object} [state] Fields of the app state.
 * @returns {Promise<{ viewer: FakeViewerPage, finish: (state?: object) => void }>} The page, and what completes the load.
 */
const startLoad = async (view, state = {}) => {
    const { drawings, documents } = await FakeEarlyDrawing.read(FILES[view])
    const earlyDrawing = new EarlyDrawing(drawings[0])
    const viewer = new FakeViewerPage([], {
        activeView: view,
        parseStatus: 'loading'
    })
    viewer.show({ earlyDrawing, ...state })

    return {
        viewer,
        finish: (more = {}) => {
            earlyDrawing.finish(documents)
            viewer.show({
                parseStatus: 'ready',
                earlyDrawing: null,
                documents: documents.map((documentModel, index) => ({
                    id: 'document-' + index,
                    documentModel
                })),
                activeDocumentId: OPENED,
                ...more
            })
        }
    }
}

/**
 * Lists the buttons above a board that do not react.
 * @param {FakeViewerPage} viewer Page.
 * @returns {boolean[]} One value for each control.
 */
const lockedControls = (viewer) =>
    viewer.content
        .querySelector('.pcb-view__toolbar')
        .children.map((control) => Boolean(control.inert))

for (const view of ['pcb', 'schematic']) {
    test(`the finished document keeps its first drawing in the page: ${view}`, async () => {
        const { viewer, finish } = await startLoad(view)
        const { drawing, page, rail } = viewer
        const shapes = drawing.querySelectorAll('*').length
        assert.ok(shapes > 10)
        assert.equal(page.body.classList.contains('is-viewer-mode'), true)
        // The sidebar has its place already, so that the drawing does not move.
        assert.equal(rail.hasAttribute('hidden'), false)
        assert.equal(rail.childNodes.length, 0)

        finish()

        assert.equal(viewer.drawing, drawing)
        assert.ok(drawing.querySelectorAll('*').length >= shapes)
        assert.notEqual(rail.childNodes.length, 0)
        assert.deepEqual(viewer.markup(), viewer.fresh())
    })

    test(`a first drawing keeps the place it was moved to: ${view}`, async () => {
        const { viewer, finish } = await startLoad(view)
        viewer.drawing.setAttribute('viewBox', '1 2 30 40')

        finish()

        assert.equal(viewer.drawing.getAttribute('viewBox'), '1 2 30 40')
    })

    test(`a first drawing leaves with a load that fails: ${view}`, async () => {
        const { viewer } = await startLoad(view)

        viewer.show({
            earlyDrawing: null,
            parseStatus: 'error',
            activeView: 'schematic'
        })

        assert.equal(viewer.drawing, null)
        assert.equal(viewer.rail.hasAttribute('hidden'), true)
        assert.equal(
            viewer.page.body.classList.contains('is-viewer-mode'),
            false
        )
    })

    test(`another view waits for the document: ${view}`, async () => {
        const { viewer, finish } = await startLoad(view)

        viewer.show({ activeView: 'bom' })
        assert.equal(viewer.drawing, null)
        assert.notEqual(viewer.content.querySelector('.viewer-loading'), null)

        viewer.show({ activeView: view })
        assert.equal(viewer.content.querySelector('.viewer-loading'), null)
        const { drawing } = viewer
        assert.notEqual(drawing, null)

        finish()
        assert.equal(viewer.drawing, drawing)
        assert.deepEqual(viewer.markup(), viewer.fresh())
    })
}

test('the running app shows a sample before its document is complete', async () => {
    const { drawings, documents } = await FakeEarlyDrawing.read(FILES.pcb)
    const viewer = new FakeViewerPage([])
    const worker = new FakeParserWorker()
    const controller = new AppController({
        state: new AppState({ activeView: 'schematic', documents: [] }),
        view: viewer.view,
        workerFactory: () => worker,
        analytics: { track() {} },
        fetcher: async () => ({
            ok: true,
            arrayBuffer: async () => new ArrayBuffer(8)
        }),
        startupSource: { type: 'demo', id: 'kicad' }
    })
    const started = controller.init()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(viewer.drawing, null)

    worker.answer('parser:drawing', { drawing: drawings[0] })
    const { drawing } = viewer
    assert.ok(drawing.querySelectorAll('*').length > 10)
    assert.equal(viewer.rail.childNodes.length, 0)

    worker.answer('parser:success', { documents })
    await started
    assert.equal(viewer.drawing, drawing)
    assert.notEqual(viewer.rail.childNodes.length, 0)
    assert.ok(!lockedControls(viewer).some(Boolean))
})

test('the controls of a board wait for its document', async () => {
    const { viewer, finish } = await startLoad('pcb')
    assert.ok(lockedControls(viewer).length > 2)
    assert.ok(lockedControls(viewer).every(Boolean))

    finish()

    assert.ok(!lockedControls(viewer).some(Boolean))
})

test('a drawing that is shown already stays where it is', async () => {
    const { viewer } = await startLoad('pcb')
    const { drawing } = viewer
    viewer.page.changes = []

    viewer.show({ statusMessage: 'Still reading' })

    assert.equal(viewer.drawing, drawing)
    assert.ok(
        viewer.page.changes.every(([element]) => !drawing.contains(element))
    )
})

test('the document of another view gets a view of its own', async () => {
    const { viewer, finish } = await startLoad('pcb')
    const { drawing } = viewer

    finish({ activeView: 'bom' })
    assert.equal(viewer.drawing, null)
    assert.deepEqual(viewer.markup(), viewer.fresh())

    viewer.show({ activeView: 'pcb' })
    assert.notEqual(viewer.drawing, drawing)
    assert.deepEqual(viewer.markup(), viewer.fresh())
})

test('a document without this first drawing is drawn itself', async () => {
    const { viewer } = await startLoad('pcb')
    const { drawing } = viewer
    const documents = await FakeViewerPage.open(FILES.pcb)

    viewer.show({
        parseStatus: 'ready',
        earlyDrawing: null,
        documents,
        activeDocumentId: OPENED
    })

    assert.notEqual(viewer.drawing, drawing)
    assert.deepEqual(viewer.markup(), viewer.fresh())
})
