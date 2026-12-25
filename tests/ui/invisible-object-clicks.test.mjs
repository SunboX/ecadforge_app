import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbObjectVisibilityModel } from '../../src/core/PcbObjectVisibilityModel.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const NET = '(net 1 "NET_A")'
const NO_PART = 0xffff
const SLIDERS = PcbObjectVisibilityModel.resolveObjectCategories().map(
    ({ key }) => key
)

/** An invented board with a part and a track on each side, a via, and a part with a drilled pad. */
const KICAD = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (net 0 "") ${NET}
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 ${['F', 'B']
     .map(
         (
             side,
             index
         ) => `(footprint "BOX" (layer "${side}.Cu") (at 112 ${90 + 14 * index})
  (property "Reference" "R${index + 1}" (at 0 -3) (layer "${side}.SilkS"))
  (pad "1" smd rect (at -2 0) (size 1 1) (layers "${side}.Cu") ${NET})
  (pad "2" smd rect (at 2 0) (size 1 1) (layers "${side}.Cu") ${NET}))
 (segment (start 125 ${84 + 26 * index}) (end 135 ${84 + 26 * index}) (width 0.5) (layer "${side}.Cu") (net 1))`
     )
     .join('\n')}
 (footprint "PIN" (layer "F.Cu") (at 142 98)
  (property "Reference" "J1" (at 0 -3) (layer "F.SilkS"))
  (pad "1" thru_hole circle (at 0 0) (size 2 2) (drill 1) (layers "*.Cu") ${NET}))
 (via (at 130 98) (size 1.6) (drill 0.8) (layers "F.Cu" "B.Cu") (net 1)))`

/**
 * Writes an invented Altium board with a part and a track on each side and a
 * via. All parts lie at the same place, beside their pads.
 * @returns {ArrayBuffer}
 */
const altium = () =>
    createNativePcbBuffer(
        ['top', 'bottom'].map((side, index) => ({
            designator: `R${index + 1}`,
            footprint: 'BOX',
            side,
            pads: [{ name: '1', x: 300 + 600 * index, y: 1000 }]
        })),
        {
            outline: [
                { x: 0, y: 0 },
                { x: 2000, y: 0 },
                { x: 2000, y: 1400 },
                { x: 0, y: 1400 }
            ],
            records: {
                Tracks6: [1, 32].map((layer, index) =>
                    FakeNativePcbDrawings.track(
                        { layer, owner: NO_PART, width: 20 },
                        [
                            [1000, 400 + 200 * index],
                            [1500, 400 + 200 * index]
                        ]
                    )
                ),
                Vias6: [FakeNativePcbDrawings.via({}, [1700, 1000])]
            }
        }
    )

/**
 * The objects at some places of a board in each format, by the sliders that hide
 * them. `parts` stands for the parts on the shown side. Only drawings of
 * CircuitJSON hide a part with its pads.
 */
const FORMATS = {
    KiCad: {
        open: () => ({ 'made/board.kicad_pcb': KICAD }),
        places: {
            track: [['tracks']],
            via: [['vias']],
            pad: [['pads'], ['parts']],
            body: [['parts']]
        }
    },
    Altium: {
        open: () => ({ 'made/board.PcbDoc': new Uint8Array(altium()) }),
        places: {
            track: [['tracks']],
            via: [['vias']],
            pad: [['pads']],
            body: [['parts']]
        }
    },
    CircuitJSON: {
        open: async () => {
            const [{ documentModel }] = await FakeViewerPage.open({
                'made/board.kicad_pcb': KICAD
            })
            return { 'made/board.json': JSON.stringify(documentModel.model) }
        },
        places: {
            track: [['tracks']],
            via: [['vias']],
            pad: [['pads', 'parts']],
            // A drilled pad is drawn like a via. Its part lies on the top.
            drill: [['vias', 'components-top']]
        }
    }
}

/**
 * Opens a board.
 * @param {string} format Name of the format.
 * @returns {Promise<{ app: FakeBoardApp, id: string, rows: object[] }>}
 */
async function openBoard(format) {
    const documents = await FakeViewerPage.open(await FORMATS[format].open())
    return {
        app: new FakeBoardApp(documents),
        id: documents[0].id,
        rows: documents[0].documentModel.model
    }
}

/**
 * Moves the sliders of a board and shows one of its sides. Nothing stays
 * selected, since a selected part turns the board to its own side, and a second
 * click on it selects it no longer.
 * @param {{ app: FakeBoardApp, id: string }} board Opened board.
 * @param {{ [slider: string]: number }} opacities Shown percentages.
 * @param {{ side?: 'top' | 'bottom', hidden?: string[] }} [options] Board side, and hidden kinds of an earlier version.
 * @returns {void}
 */
function slide({ app, id }, opacities, { side = 'top', hidden = [] } = {}) {
    app.set({
        hiddenPcbObjects: { [id]: hidden },
        pcbObjectOpacities: { [id]: opacities },
        selectedPcbComponents: {},
        selectedNets: {}
    })
    app.turn(side)
}

/**
 * Finds the places to click on one side of a board.
 * @param {object[]} rows Rows of the board.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {{ [name: string]: { x: number, y: number } }} Places in millimeters.
 */
function placesOn(rows, side) {
    const find = (type, matches = () => true) =>
        rows.find((row) => row.type === type && matches(row))
    const isHere = ({ layer }) => layer === side
    const [start, end] = find('pcb_trace', ({ route }) =>
        route.every(isHere)
    ).route

    return {
        track: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
        via: find('pcb_via'),
        pad: find('pcb_smtpad', isHere),
        body: find('pcb_component', isHere).center,
        drill: find('pcb_plated_hole')
    }
}

for (const [format, { places }] of Object.entries(FORMATS)) {
    test(`What a slider makes invisible cannot be clicked: ${format}`, async () => {
        const board = await openBoard(format)

        for (const side of ['top', 'bottom']) {
            const points = placesOn(board.rows, side)

            for (const slider of ['', ...SLIDERS]) {
                const hidden = slider.replace('components-' + side, 'parts')
                for (const [place, objects] of Object.entries(places)) {
                    slide(board, slider ? { [slider]: 0 } : {}, { side })
                    assert.equal(
                        board.app.click(points[place].x, points[place].y)
                            .length,
                        objects.filter(
                            (sliders) =>
                                !sliders.includes(slider) &&
                                !sliders.includes(hidden)
                        ).length,
                        [side, place, slider].join(' ')
                    )
                }
            }
        }
    })
}

test('What is nearly invisible can still be clicked', async () => {
    const board = await openBoard('KiCad')
    const { x, y } = placesOn(board.rows, 'top').track

    for (const [opacities, hidden, count] of [
        [{ tracks: 1 }, [], 1],
        [{ tracks: 0 }, [], 0],
        // The slider counts more than a kind that an earlier version hid.
        [{}, ['tracks'], 0],
        [{ tracks: 40 }, ['tracks'], 1]
    ]) {
        slide(board, opacities, { hidden })
        assert.equal(
            board.app.click(x, y).length,
            count,
            JSON.stringify(opacities)
        )
    }
})

test('Visible pads select their part, even if the parts are hidden', async () => {
    const board = await openBoard('KiCad')
    const { pad, body } = placesOn(board.rows, 'top')

    for (const [opacities, atPad, atBody] of [
        [{}, 'R1', 'R1'],
        [{ 'components-top': 0 }, 'R1', undefined],
        [{ pads: 0 }, 'R1', 'R1'],
        [{ 'components-top': 0, pads: 0 }, undefined, undefined]
    ]) {
        for (const [{ x, y }, expected] of [
            [pad, atPad],
            [body, atBody]
        ]) {
            slide(board, opacities)
            board.app.click(x, y)
            assert.equal(
                board.app.snapshot.selectedPcbComponents[board.id],
                expected,
                JSON.stringify(opacities)
            )
        }
    }
})

test('The pointer passes over invisible objects', async () => {
    const board = await openBoard('KiCad')
    const { app } = board
    const { track, body } = placesOn(board.rows, 'top')

    for (const [{ x, y }, slider] of [
        [track, 'tracks'],
        [body, 'components-top']
    ]) {
        for (const [opacity, cursor] of [
            [100, 'pointer'],
            [1, 'pointer'],
            [0, '']
        ]) {
            slide(board, { [slider]: opacity })
            app.point('mousemove', x, y)
            assert.equal(app.drawing.style.cursor || '', cursor, slider)
        }
    }
})

test('A measured area leaves invisible objects out', async () => {
    const isPart =
        (...references) =>
        ({ detail }) =>
            references.includes(detail.split(' ')[0])
    const isKind =
        (name) =>
        ({ kind }) =>
            kind === name

    for (const [format, isOfHiddenPart] of [
        ['CircuitJSON', isPart('R1', 'J1')],
        // Its drawing keeps the pads and the silkscreen of these parts.
        ['KiCad', () => false]
    ]) {
        const board = await openBoard(format)
        const select = () => board.app.selectArea([101, 81], [149, 114])
        slide(board, {})
        const all = select()
        assert.ok(
            ['track', 'via', 'pad'].every((kind) => all.some(isKind(kind)))
        )
        assert.ok(['R1', 'J1'].every((part) => all.some(isPart(part))))

        for (const [slider, isHidden] of [
            ['tracks', isKind('track')],
            ['vias', isKind('via')],
            ['pads', isKind('pad')],
            ['components-top', isOfHiddenPart]
        ]) {
            slide(board, { [slider]: 0 })
            assert.deepEqual(
                select(),
                all.filter((row) => !isHidden(row)),
                [format, slider].join(' ')
            )
        }
    }
})

test('What a slider makes invisible cannot be clicked: Gerber', async () => {
    const app = await FakeGerberApp.open()
    // A track, a hole, and a hole with two pads and the end of a track.
    const places = [
        [12, 5],
        [36, 4],
        [10, 22]
    ]

    for (const [slider, expected] of [
        ['page', ['line', 'drill', 'flash line flash drill']],
        ['tracks', ['', 'drill', 'flash flash drill']],
        ['pads', ['line', 'drill', 'line drill']],
        ['holes', ['line', '', 'flash line flash']]
    ]) {
        app.set({ pcbObjectOpacities: { board: { [slider]: 0 } } })
        assert.deepEqual(
            places.map(([x, y]) => app.click(x, y)),
            expected,
            slider
        )
    }
})

test('The sliders of parts hide parts only, and all that belongs to them', async () => {
    const board = await openBoard('CircuitJSON')
    const { app } = board

    for (const side of ['top', 'bottom']) {
        slide(board, { ['components-' + side]: 0 }, { side })
        const [, selector] = /^\.pcb-svg (.+?) \{ opacity: 0 /u.exec(
            app.objectRules
        )
        const hidden = new Set(app.drawing.querySelectorAll(selector))
        const reference = side === 'top' ? 'R1' : 'R2'
        const parts = app.drawing.querySelectorAll(
            `[data-component-key="${reference}"]`
        )

        assert.ok(parts.length > 3, side)
        assert.ok(
            parts.every((shape) => hidden.has(shape)),
            side
        )
        assert.equal(
            app.drawing
                .querySelectorAll('.pcb-track')
                .some((shape) => hidden.has(shape)),
            false,
            side
        )
    }
})
