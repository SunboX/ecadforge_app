import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254
const ANGLES = [0, 30, 90, 200]

/** Place of the part on the fake native board in mil. */
const PLACE = 100

/** Sides and angles that a part can have on its board. */
const PLACEMENTS = ['top', 'bottom'].flatMap((side) =>
    [0, 90, 37].map((turn) => ({ side, turn }))
)

/** Layers of a native board by the side of the part they are on. */
const ALTIUM_LAYERS = {
    top: { own: 33, opposite: 34 },
    bottom: { own: 34, opposite: 33 }
}

/**
 * Lists texts of a footprint as a library holds them: on both sides, turned,
 * and readable or mirrored.
 * @param {string[]} layers Names of the layers.
 * @returns {{ text: string, layer: string, x: number, y: number, angle: number, isMirrored: boolean }[]} Places with `y` counting up.
 */
function libraryTexts(layers) {
    return layers
        .flatMap((layer) =>
            [false, true].flatMap((isMirrored) =>
                ANGLES.map((angle) => ({ layer, isMirrored, angle }))
            )
        )
        .map((text, index) => ({
            ...text,
            text: 'R' + index,
            x: (index % 4) * 2 - 3,
            y: Math.floor(index / 4) - 2
        }))
}

/**
 * Turns a place around the middle of the part.
 * @param {number} x Place along the footprint.
 * @param {number} y Place across the footprint, counting up.
 * @param {number} degrees Angle, counter-clockwise.
 * @returns {[number, number]}
 */
function turned(x, y, degrees) {
    const radians = (degrees * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    return [x * cos - y * sin, x * sin + y * cos]
}

/**
 * Brings an angle between zero and a full turn.
 * @param {number} angle Angle in degrees.
 * @returns {number}
 */
function fullTurn(angle) {
    return (Math.round(((angle % 360) + 360) % 360) + 360) % 360
}

/**
 * Reads the free texts of an exported KiCad footprint.
 * @param {object} result Export result.
 * @returns {object[]} Texts like those of the library.
 */
function kicadTexts(result) {
    return children(result.tree('kicad/LAND.kicad_mod'), 'fp_text')
        .filter((node) => /^R\d+$/u.test(node[2]))
        .map((node) => {
            const [x, y, angle = 0] = child(node, 'at').slice(1)
            const justify = child(child(node, 'effects'), 'justify') || []
            return {
                text: node[2],
                layer: child(node, 'layer')[1],
                x: Number(x.toFixed(3)) + 0,
                y: 0 - Number(y.toFixed(3)),
                angle: fullTurn(angle),
                isMirrored: justify.includes('mirror')
            }
        })
}

/**
 * Sorts texts by what they show.
 * @param {object[]} texts Texts.
 * @returns {object[]}
 */
function sorted(texts) {
    return [...texts].sort((left, right) =>
        left.text.localeCompare(right.text, 'en', { numeric: true })
    )
}

/**
 * Opens a fake KiCad board. KiCad turns a part over around its horizontal axis
 * and mirrors its texts on layers that belong to a side.
 * @param {object[]} texts Texts of the footprint.
 * @param {{ side: string, turn: number }} placement Placement of the part.
 * @returns {Promise<object[]>}
 */
function openKicadBoard(texts, { side, turn }) {
    const isBottom = side === 'bottom'
    const others = { F: 'B', B: 'F' }
    const more = texts.map(({ text, layer, x, y, angle, isMirrored }) => {
        const isSided = /^[FB]\./u.test(layer)
        const placed =
            isBottom && isSided ? others[layer[0]] + layer.slice(1) : layer
        const mirror = isMirrored !== (isBottom && isSided)
        return `(fp_text user "${text}"
            (at ${x} ${isBottom ? y : -y} ${fullTurn((isBottom ? 180 - angle : angle) + turn)})
            (unlocked yes) (layer "${placed}")
            (effects (font (size 1 1) (thickness 0.15))
                (justify left bottom${mirror ? ' mirror' : ''})))`
    })
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                isBottom,
                angle: turn,
                more: more.join(' ')
            })
        ])
    })
}

/**
 * Opens a fake native Altium board. Altium Designer turns a part over around
 * its vertical axis.
 * @param {object[]} texts Texts of the footprint.
 * @param {{ side: 'top' | 'bottom', turn: number }} placement Placement of the part.
 * @returns {Promise<object[]>}
 */
function openAltiumBoard(texts, { side, turn }) {
    const isBottom = side === 'bottom'
    const at = (x, y) =>
        turned(isBottom ? -x : x, y, turn).map(
            (value) => PLACE + value / MILLIMETERS
        )
    const [x, y] = at(0, 0)
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [
                    {
                        designator: 'U1',
                        footprint: 'LAND',
                        side,
                        rotation: turn,
                        pads: [{ name: '1', x, y }]
                    }
                ],
                {
                    records: {
                        Texts6: texts.map((text) =>
                            FakeNativePcbDrawings.text(
                                {
                                    layer: ALTIUM_LAYERS[side][text.layer],
                                    rotation: fullTurn(
                                        (isBottom ? -text.angle : text.angle) +
                                            turn
                                    ),
                                    isMirrored: text.isMirrored !== isBottom
                                },
                                at(text.x, text.y),
                                text.text
                            )
                        )
                    }
                }
            )
        )
    })
}

for (const placement of PLACEMENTS) {
    const name = placement.side + ' at ' + placement.turn

    test(`texts of a KiCad part read as in its library, ${name}`, async () => {
        const texts = libraryTexts(['F.SilkS', 'B.SilkS', 'F.Fab', 'Dwgs.User'])
        const documents = await openKicadBoard(texts, placement)
        const result = await FakePartDocuments.export('kicad', documents)

        assert.deepEqual(sorted(kicadTexts(result)), sorted(texts))
    })

    test(`texts of an Altium part read as in its library, ${name}`, async () => {
        const texts = libraryTexts(['own', 'opposite'])
        const documents = await openAltiumBoard(texts, placement)
        const kicad = await FakePartDocuments.export('kicad', documents)
        const altium = await FakePartDocuments.export('altium', documents)
        const on = (layers) =>
            texts.map((text) => ({ ...text, layer: layers[text.layer] }))

        assert.deepEqual(
            sorted(kicadTexts(kicad)),
            on({ own: 'F.SilkS', opposite: 'B.SilkS' })
        )
        assert.deepEqual(
            sorted(
                AltiumLibraryProbe.footprint(
                    altium.bytes('altium/LAND.PcbLib')
                ).texts.filter(({ text }) => /^R\d+$/u.test(text))
            ).map(({ rotation, x, y, ...text }) => ({
                ...text,
                x: Number((x * MILLIMETERS).toFixed(3)) + 0,
                y: Number((y * MILLIMETERS).toFixed(3)) + 0,
                angle: fullTurn(rotation)
            })),
            on(ALTIUM_LAYERS.top)
        )
    })
}

test('texts of tscircuit that do not state it read from their own side', async () => {
    for (const [side, other] of [
        ['top', 'bottom'],
        ['bottom', 'top']
    ]) {
        const text = (index, layer, fields) => ({
            type: 'pcb_silkscreen_text',
            pcb_silkscreen_text_id: 'text_' + index,
            pcb_component_id: 'pcb_u1',
            text: 'R' + index,
            layer,
            font_size: 1,
            anchor_position: { x: 40, y: 30 },
            anchor_alignment: 'center',
            ccw_rotation: 30,
            ...fields
        })
        const documents = await FakePartDocuments.open({
            'made/part.json': JSON.stringify([
                {
                    type: 'source_component',
                    source_component_id: 'source_u1',
                    name: 'U1',
                    ftype: 'simple_chip',
                    footprint: 'LAND'
                },
                {
                    type: 'pcb_component',
                    pcb_component_id: 'pcb_u1',
                    source_component_id: 'source_u1',
                    center: { x: 40, y: 30 },
                    width: 5,
                    height: 3,
                    rotation: 0,
                    layer: side
                },
                {
                    type: 'pcb_smtpad',
                    pcb_smtpad_id: 'pad_1',
                    pcb_component_id: 'pcb_u1',
                    layer: side,
                    shape: 'rect',
                    x: 40,
                    y: 30,
                    width: 1,
                    height: 1
                },
                text(0, side, {}),
                text(1, other, {}),
                text(2, other, { is_mirrored: other === 'top' }),
                text(3, other, { is_mirrored: other === 'bottom' })
            ])
        })
        const result = await FakePartDocuments.export('kicad', documents)
        const angle = side === 'top' ? 30 : 330

        assert.deepEqual(
            sorted(kicadTexts(result)).map((shown) => [
                shown.layer,
                shown.angle,
                shown.isMirrored
            ]),
            [
                ['F.SilkS', angle, false],
                ['B.SilkS', angle, true],
                ['B.SilkS', angle, false],
                ['B.SilkS', angle, true]
            ],
            side
        )
    }
})

test('notes in Altium libraries keep the alignment of their source file', async () => {
    const at = (alignment) => `(fp_text user "NOTE" (at 0 0 0) (layer "F.Fab")
        (effects (font (size 1 1) (thickness 0.15)) (justify ${alignment})))`
    const places = []
    for (const alignment of ['left', 'right']) {
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                FakePartDocuments.footprint({ more: at(alignment) })
            ])
        })
        const result = await FakePartDocuments.export('altium', documents)
        const { texts } = AltiumLibraryProbe.footprint(
            result.bytes('altium/LAND.PcbLib')
        )
        places.push(texts.find(({ text }) => text === 'NOTE').x)
    }

    assert.equal(places[0], 0)
    assert.ok(places[1] < 0)
})
