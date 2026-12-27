import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/** Lines of a rectangle on a board. */
const LINE = '(stroke (width 0.05) (type solid))'

/** Library symbol whose body has round corners, as KiCad 10 writes them. */
const SYMBOL = FakePartDocuments.symbol({
    units: [
        {
            body: `(rectangle (start -7.62 5.08) (end 7.62 -5.08) (radius 2.54)
                (stroke (width 0.254) (type default))
                (fill (type background)))`,
            pins: FakePartDocuments.PINS
        }
    ]
})

/**
 * Opens a KiCad 10 board of 40 x 30 mm. Its corners have a radius of 8 mm, its
 * cutout is so round that it is a circle, and the pad of its part has round
 * ends.
 * @returns {Promise<FakeBoardApp>}
 */
async function openBoard() {
    return new FakeBoardApp(
        await FakeViewerPage.open({
            'made/board.kicad_pcb': `(kicad_pcb (version 20260206) (generator "pcbnew")
             (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user))
             (gr_rect (start 100 80) (end 140 110) (radius 8) ${LINE} (fill no) (layer "Edge.Cuts"))
             (gr_rect (start 105 95) (end 115 105) (radius 5) ${LINE} (fill no) (layer "Edge.Cuts"))
             (footprint "Made:Pad" (layer "F.Cu") (at 125 100)
              (property "Reference" "J1" (at 0 -4) (layer "F.SilkS"))
              (pad "1" smd custom (at 0 0) (size 1 1) (layers "F.Cu")
               (options (clearance outline) (anchor circle))
               (primitives (gr_rect (start -2 -1) (end 2 1) (radius 1) (width 0) (fill yes))))))`
        })
    )
}

test('the board view rounds the edge and the cutouts of a KiCad 10 board', async () => {
    const app = await openBoard()

    for (const side of ['top', 'bottom']) {
        app.turn(side)
        assert.deepEqual(
            {
                corner: app.showsBoard(101, 81),
                besideCorner: app.showsBoard(104, 84),
                cutout: app.showsBoard(110, 100),
                besideCutout: app.showsBoard(106, 96)
            },
            {
                corner: false,
                besideCorner: true,
                cutout: false,
                besideCutout: true
            },
            side
        )
    }
})

test('a click beside the round end of a KiCad 10 pad does not meet the pad', async () => {
    const app = await openBoard()

    // On the pad the sidebar lists it together with its part.
    assert.equal(app.click(126.6, 100.6).length, 2)
    assert.equal(app.click(126.9, 100.9).length, 1)
})

test('symbols of KiCad 10 have round corners on sheets, in libraries, and in exports', async () => {
    const documents = await FakeViewerPage.open({
        'made/sheet.kicad_sch': FakePartDocuments.sheet([{}], [SYMBOL]),
        'made/parts.kicad_sym': `(kicad_symbol_lib (version 20251024)
            (generator "made") ${SYMBOL.replace('Made:', '')})`
    })
    const page = new FakeViewerPage(documents, { activeView: 'schematic' })

    for (const { id } of documents) {
        page.show({ activeDocumentId: id })
        const bodies = page.drawing
            .querySelectorAll('.schematic-rect, .schematic-shape--rect')
            .map((body) =>
                ['width', 'height', 'rx'].map((name) =>
                    Number(body.getAttribute(name))
                )
            )
        assert.ok(bodies.length > 0, id)
        for (const body of bodies) assert.deepEqual(body, [15.24, 10.16, 2.54])
    }

    const [sheet] = documents
    const { text } = await FakePartDocuments.export('circuitjson', [sheet])
    const rows = JSON.parse(text('circuitjson/UNEVEN.circuit.json'))
    assert.deepEqual(
        rows
            .filter(({ type }) => type === 'schematic_rect')
            .map((row) => row.corner_radius),
        [2.54]
    )
})
