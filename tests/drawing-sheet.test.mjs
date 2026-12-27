import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerEarlyDrawing } from '../src/AppControllerEarlyDrawing.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { DrawingSheetPreference } from '../src/core/DrawingSheetPreference.mjs'
import { EarlyDrawing } from '../src/ui/EarlyDrawing.mjs'
import { SchematicViewRenderer } from '../src/ui/SchematicViewRenderer.mjs'
import { FakeEarlyDrawing } from './helpers/FakeEarlyDrawing.mjs'
import { FakeProjectArchives } from './helpers/FakeProjectArchives.mjs'
import { FakeViewerPage } from './helpers/FakeViewerPage.mjs'

const imported = {
    'sample.SchDoc': FakeProjectArchives.SHEET.replace(
        'BorderOn=F|TitleBlockOn=F',
        'BorderOn=T|TitleBlockOn=T'
    )
}
const native = { 'sample.kicad_sch': FakeViewerPage.SHEET }
const chrome = /class="sheet-(?:frame|title-block|zone-)/u

test('The sheet mode survives a reload, invalid values and unavailable storage are harmless', () => {
    const values = new Map()
    const storage = {
        getItem: (key) => values.get(key),
        setItem: (key, value) => values.set(key, value)
    }
    const blocked = {
        getItem() {
            throw new Error('denied')
        },
        setItem() {
            throw new Error('denied')
        }
    }
    assert.equal(DrawingSheetPreference.read(storage), 'auto')
    DrawingSheetPreference.write('empty', storage)
    assert.equal(DrawingSheetPreference.read(storage), 'empty')
    DrawingSheetPreference.write('invalid', storage)
    assert.equal(DrawingSheetPreference.read(storage), 'auto')
    assert.doesNotThrow(() => DrawingSheetPreference.write('source', blocked))
    assert.equal(DrawingSheetPreference.read(blocked), 'auto')
    const state = new AppState({ drawingSheet: 'invalid' })
    assert.equal(state.getSnapshot().drawingSheet, 'auto')
    assert.equal(state.setValue('drawingSheet', 'empty').drawingSheet, 'empty')
    assert.equal(state.patch({ drawingSheet: true }).drawingSheet, 'auto')
})

test('Imported and native drawings choose different defaults and cache their own variants', async () => {
    for (const files of [imported, native]) {
        const [entry] = await FakeViewerPage.open(files)
        const draw = (drawingSheet) =>
            SchematicViewRenderer.prepare(
                entry.documentModel,
                '',
                '',
                drawingSheet
            ).drawing
        const first = draw()
        const source = draw('source')
        const empty = draw('empty')
        assert.match(source.markup, /class="sheet-title-block"/u)
        assert.match(source.markup, /class="sheet-frame"/u)
        assert.doesNotMatch(empty.markup, chrome)
        assert.notEqual(source, empty)
        assert.equal(first, files === imported ? empty : source)
        assert.equal(draw('empty'), empty)
        assert.equal(draw('source'), source)
        assert.equal(draw(), first)
        assert.equal(empty.isEmpty, false)
    }
})

test('The worker paints the requested layout and cannot replace a different selection on arrival', async () => {
    for (const [files, mode, other] of [
        [imported, 'source', 'empty'],
        [native, 'empty', 'source']
    ]) {
        const state = new AppState({ drawingSheet: mode })
        const early = new AppControllerEarlyDrawing(state, {
            chosenView: () => 'schematic',
            adoptPreferredView: true
        })
        const { documents, drawings } = await FakeEarlyDrawing.read(
            files,
            early.wish
        )
        const actual = drawings[0]
        assert.equal(actual.drawingSheet, mode)
        assert.equal(chrome.test(actual.markup), mode === 'source')
        const [model] = documents
        const drawing = new EarlyDrawing(actual)
        drawing.finish(documents)
        assert.equal(
            SchematicViewRenderer.prepare(model, '', '', mode).drawing.markup,
            actual.markup
        )
        assert.equal(
            chrome.test(
                SchematicViewRenderer.prepare(model, '', '', other).drawing
                    .markup
            ),
            other === 'source'
        )
    }
})

test('Changing the worksheet keeps the positions, viewport and current symbol', async () => {
    const documents = await FakeViewerPage.open(native)
    const activeDocumentId = documents[0].id
    const viewer = new FakeViewerPage(documents, {
        activeView: 'schematic',
        activeDocumentId,
        selectedPcbComponents: { [activeDocumentId]: 'U1' }
    })
    viewer.show()
    const box = '20 40 1700 1350'
    viewer.drawing.setAttribute('viewBox', box)
    const mark = () =>
        viewer.drawing.querySelector('.schematic-symbol-highlight')?.outerHTML
    const first = mark()
    assert.ok(first)
    for (const drawingSheet of ['empty', 'auto', 'empty', 'source']) {
        viewer.show({ drawingSheet })
        assert.equal(
            Boolean(viewer.drawing.querySelector('.sheet-frame')),
            drawingSheet !== 'empty'
        )
        assert.equal(viewer.drawing.getAttribute('viewBox'), box)
        assert.equal(mark(), first)
    }
})
