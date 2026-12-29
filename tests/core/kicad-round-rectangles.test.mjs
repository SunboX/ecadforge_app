import assert from 'node:assert/strict'
import test from 'node:test'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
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

/**
 * Exports the part of a sheet for Altium Designer and reads the drawings of its symbol.
 * @param {object} sheet Opened sheet.
 * @param {string[]} kinds Numbers of the records to return.
 * @returns {Promise<Record<string, string>[]>}
 */
async function altiumRecords(sheet, kinds) {
    const { bytes } = await FakePartDocuments.export('altium', [sheet])
    const { records } = AltiumLibraryProbe.symbol(bytes('altium/UNEVEN.SchLib'))

    return records.filter(({ RECORD }) => kinds.includes(RECORD))
}

test('symbols of KiCad 10 keep their round corners in Altium Designer', async () => {
    // A symbol is exported the way it lies on its sheet.
    for (const [turn, size] of [
        [0, [60, 40]],
        [90, [40, 60]]
    ]) {
        const [sheet] = await FakeViewerPage.open({
            'made/sheet.kicad_sch': FakePartDocuments.sheet(
                [{ place: `(at 101.6 63.5 ${turn})` }],
                [SYMBOL]
            )
        })

        assert.deepEqual(
            (await altiumRecords(sheet, ['10', '14'])).map((body) => ({
                kind: body.RECORD,
                size: ['X', 'Y'].map(
                    (axis) => body[`Corner.${axis}`] - body[`Location.${axis}`]
                ),
                corners: [body.CornerXRadius, body.CornerYRadius],
                isFilled: body.IsSolid
            })),
            [{ kind: '10', size, corners: ['10', '10'], isFilled: 'T' }]
        )
    }
})

test('slanted rectangles keep their round corners in Altium Designer', async () => {
    const [sheet] = await FakeViewerPage.open({
        'made/sheet.kicad_sch': FakePartDocuments.sheet([{}], [SYMBOL])
    })
    const { text } = await FakePartDocuments.export('circuitjson', [sheet])
    const rows = JSON.parse(text('circuitjson/UNEVEN.circuit.json'))
    const areas = {}
    for (const radius of [0, 2.54]) {
        const [slanted] = await FakeViewerPage.open({
            'made/slanted.circuit.json': JSON.stringify(
                rows.map((row) =>
                    row.type === 'schematic_rect'
                        ? { ...row, rotation: 45, corner_radius: radius }
                        : row
                )
            )
        })
        const [area, ...others] = await altiumRecords(slanted, [
            '7',
            '10',
            '14'
        ])
        assert.deepEqual([area.RECORD, others.length], ['7', 0])
        areas[radius] = Array.from(
            { length: Number(area.LocationCount) },
            (_, index) =>
                ['X', 'Y'].map(
                    (axis) =>
                        Number(area[axis + (index + 1)] ?? 0) +
                        Number(area[`${axis}${index + 1}_Frac`] ?? 0) / 100000
                )
        )
    }
    // How far the shape reaches from its middle, in steps of 10 mil. The body
    // measures 60 x 40 steps, its corners have a radius of 10.
    const reach = (points) => {
        const xs = points.map(([x]) => x)
        return (Math.max(...xs) - Math.min(...xs)) / 2
    }

    assert.equal(areas[0].length, 4)
    assert.ok(Math.abs(reach(areas[0]) - 50 * Math.SQRT1_2) < 0.01)
    assert.ok(Math.abs(reach(areas[2.54]) - (30 * Math.SQRT1_2 + 10)) < 0.01)
})
