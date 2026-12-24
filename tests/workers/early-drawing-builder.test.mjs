import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbLayerVisibilityModel } from '../../src/core/PcbLayerVisibilityModel.mjs'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { EarlyDrawing } from '../../src/ui/EarlyDrawing.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { EarlyDrawingBuilder } from '../../src/workers/EarlyDrawingBuilder.mjs'
import { FakeEarlyDrawing } from '../helpers/FakeEarlyDrawing.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const BOARD = 'made/board.kicad_pcb'
const SHEET = 'made/sheet.kicad_sch'
const PROJECT = {
    [BOARD]: FakeViewerPage.BOARD,
    [SHEET]: FakeViewerPage.SHEET
}

/** Translation of a page in a made-up language. */
const translate = (key) => `<${key} & "more">`

/**
 * Names the documents that were drawn.
 * @param {{ [path: string]: string }} files Contents by path.
 * @param {object} [wish] What the page knows about the view that comes first.
 * @returns {Promise<string[]>}
 */
const drawnFiles = async (files, wish) =>
    (await FakeEarlyDrawing.read(files, wish)).drawings.map(
        ({ view, fileName }) => view + ' ' + fileName
    )

test('the drawing of a board equals the view of the finished document', async () => {
    const { drawings, documents } = await FakeEarlyDrawing.read({
        [BOARD]: FakeViewerPage.BOARD
    })
    const [documentModel] = documents
    const wanted = PcbViewRenderer.prepare(
        documentModel,
        'top',
        translate,
        PcbLayerVisibilityModel.withMechanicalDrawingsHiddenByDefault({}, [
            { id: 'made', documentModel }
        ]).made,
        [],
        '',
        {},
        '',
        { documentId: 'made' }
    )

    assert.equal(drawings.length, 1)
    assert.equal(drawings[0].view, 'pcb')
    assert.equal(drawings[0].fileName, BOARD)
    const view = new EarlyDrawing(drawings[0]).render(translate)
    assert.equal(view.toString(), wanted.toString())
    assert.equal(view.drawing.key, wanted.drawing.key)
    assert.match(view.toString(), /&lt;[\w.]+ &amp; &quot;more&quot;&gt;/u)
    assert.doesNotMatch(view.toString(), /[\uE000\uE001]/u)
})

test('the drawing of a sheet equals the one of the finished document', async () => {
    for (const files of [
        { [SHEET]: FakeViewerPage.SHEET },
        { 'made/sheet.SchDoc': FakeProjectArchives.SHEET }
    ]) {
        const { drawings, documents } = await FakeEarlyDrawing.read(files)

        assert.deepEqual(drawings, [
            {
                view: 'schematic',
                fileName: Object.keys(files)[0],
                markup: SchematicViewRenderer.prepare(documents[0]).drawing
                    .markup
            }
        ])
    }
})

test('the document that the page shows first is drawn', async () => {
    const open = { adoptPreferredView: true }

    // The last design of a load decides.
    assert.deepEqual(await drawnFiles(PROJECT), ['schematic ' + SHEET])
    assert.deepEqual(
        await drawnFiles(PROJECT, { ...open, chosenView: 'pcb' }),
        ['pcb ' + BOARD]
    )
    assert.deepEqual(
        await drawnFiles(PROJECT, { ...open, preferredView: 'pcb' }),
        ['pcb ' + BOARD]
    )
    // The other views do not start with such a drawing.
    for (const view of ['3d', 'bom', 'diagnostics']) {
        assert.deepEqual(
            await drawnFiles(PROJECT, { ...open, preferredView: view }),
            []
        )
    }
})

test('a link to one of several sheets draws this sheet', async () => {
    const files = {
        'made/a.kicad_sch': FakeViewerPage.SHEET,
        'made/b.kicad_sch': FakeViewerPage.SHEET,
        'made/c.kicad_sch': FakeViewerPage.SHEET
    }
    for (const fileName of Object.keys(files)) {
        assert.deepEqual(
            await drawnFiles(files, {
                adoptPreferredView: true,
                preferredDocument: fileName
            }),
            ['schematic ' + fileName]
        )
    }
})

test('a load beside open documents draws for the open view', async () => {
    const draw = (activeView) =>
        drawnFiles(PROJECT, { adoptPreferredView: false, activeView })

    assert.deepEqual(await draw('pcb'), ['pcb ' + BOARD])
    assert.deepEqual(await draw('schematic'), ['schematic ' + SHEET])
    assert.deepEqual(await draw('3d'), [])
    assert.deepEqual(await draw('bom'), [])
    // The view stays open, although the new file does not fit.
    assert.deepEqual(
        await drawnFiles(
            { [SHEET]: FakeViewerPage.SHEET },
            { adoptPreferredView: false, activeView: 'pcb' }
        ),
        []
    )
})

test('files without a drawing of their own have no first drawing', async () => {
    assert.deepEqual(
        await drawnFiles({ 'made/made.PrjPcb': FakeProjectArchives.PROJECT }),
        []
    )
    // The view of a footprint shows the finished document, not the board that
    // its file does not hold.
    const library = await FakeEarlyDrawing.read({
        'made/land.kicad_mod': FakePartDocuments.footprint()
    })
    assert.deepEqual(library.drawings, [])
    assert.equal(EcadDocumentType.kind(library.documents[0]), 'pcb')
    // The document of an empty sheet opens in another view.
    const empty = await FakeEarlyDrawing.read({
        [SHEET]: FakePartDocuments.sheet([], [])
    })
    assert.deepEqual(empty.drawings, [])
    assert.notEqual(EcadDocumentType.kind(empty.documents[0]), 'schematic')
})

test('a drawing that fails leaves the load alone', () => {
    const drawings = []
    const { select, onNativeModel } = new EarlyDrawingBuilder(
        { adoptPreferredView: true },
        (drawing) => drawings.push(drawing)
    ).firstDocument
    const outlines = [{ fileName: BOARD, kind: 'pcb', pcb: {} }]

    assert.equal(select(outlines), BOARD)
    let isRead = false
    const broken = {
        sourceFormat: 'kicad',
        pcb: {
            get layers() {
                isRead = true
                throw new Error('Broken board')
            }
        }
    }
    assert.doesNotThrow(() => onNativeModel(broken, BOARD))
    assert.equal(isRead, true)
    assert.deepEqual(drawings, [])
})
