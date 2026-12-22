import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254

/**
 * Height of the feet of the letters above the place of a KiCad text that is
 * aligned at its bottom, for a size of 1 mm and a pen of 0.15 mm.
 */
const KICAD_FEET = 0.17 - 1 / 21 + 0.0078

/** Room between the place of such a text and its first letter, `N` or `R`. */
const KICAD_ROOM = 5 / 21 + 0.099
const ANGLES = [0, 30, 90, 200]

/** Number of inner copper layers of the fake KiCad board. */
const INNER_LAYERS = 30

/** Place of the part on the fake native board in mil. */
const PLACE = 100

/** Sides and angles that a part can have on its board. */
const PLACEMENTS = ['top', 'bottom'].flatMap((side) =>
    [0, 90, 37].map((turn) => ({ side, turn }))
)

/** Layers of a native board by the side of the part they are on. */
const ALTIUM_LAYERS = {
    top: { own: 33, opposite: 34, copper: 1, oppositeCopper: 32 },
    bottom: { own: 34, opposite: 33, copper: 32, oppositeCopper: 1 }
}

/** Layers of KiCad that only notes are on, with their numbers in Altium Designer. */
const NOTE_LAYERS = {
    'F.Cu': 1,
    'In1.Cu': 2,
    'In30.Cu': 31,
    'B.Cu': 32,
    'F.Mask': 37,
    'B.Mask': 38,
    'F.CrtYd': 71,
    'B.CrtYd': 72,
    'Dwgs.User': 68,
    'Cmts.User': 67,
    'Eco1.User': 66,
    'Eco2.User': 65,
    'User.3': 59,
    'User.20': 68,
    Margin: 68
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
 * Opens a fake KiCad board. KiCad turns a part over around its horizontal axis,
 * mirrors its texts on copper and on layers that belong to a side, and counts
 * its inner layers from the other side.
 * @param {object[]} texts Texts of the footprint.
 * @param {{ side: string, turn: number }} placement Placement of the part.
 * @returns {Promise<object[]>}
 */
function openKicadBoard(texts, { side, turn }) {
    const isBottom = side === 'bottom'
    const others = { F: 'B', B: 'F' }
    const otherLayer = (layer) =>
        layer
            .replace(/^[FB](?=\.)/u, (from) => others[from])
            .replace(/(?<=^In)\d+/u, (inner) => INNER_LAYERS + 1 - inner)
    const more = texts.map(({ text, layer, x, y, angle, isMirrored }) => {
        const isSided = otherLayer(layer) !== layer
        const placed = isBottom ? otherLayer(layer) : layer
        const mirror = isMirrored !== (isBottom && isSided)
        return `(fp_text user "${text}"
            (at ${x} ${isBottom ? y : -y} ${fullTurn((isBottom ? 180 - angle : angle) + turn)})
            (unlocked yes) (layer "${placed}")
            (effects (font (size 1 1) (thickness 0.15))
                (justify left bottom${mirror ? ' mirror' : ''})))`
    })
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(
            [
                FakePartDocuments.footprint({
                    isBottom,
                    angle: turn,
                    more: more.join(' ')
                })
            ],
            INNER_LAYERS
        )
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
                                    isMirrored: text.isMirrored !== isBottom,
                                    margin: text.margin,
                                    frame: text.frame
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

/**
 * Reads the free texts of an exported Altium footprint.
 * @param {object} result Export result.
 * @returns {object[]} Texts like those of the library, with layer numbers.
 */
function altiumTexts(result) {
    return AltiumLibraryProbe.footprint(result.bytes('altium/LAND.PcbLib'))
        .texts.filter(({ text }) => /^R\d+$/u.test(text))
        .map(({ text, layer, rotation, x, y, isMirrored }) => ({
            text,
            layer,
            isMirrored,
            x: Number((x * MILLIMETERS).toFixed(3)) + 0,
            y: Number((y * MILLIMETERS).toFixed(3)) + 0,
            angle: fullTurn(rotation)
        }))
}

/**
 * Reads the filled areas of the free texts of an exported Altium footprint.
 * @param {object} result Export result.
 * @returns {{ text: string, height: number, isInverted: boolean, margin: number, frame: object | null }[]} Lengths in mil.
 */
function altiumAreas(result) {
    const { texts } = AltiumLibraryProbe.footprint(
        result.bytes('altium/LAND.PcbLib')
    )
    return sorted(texts.filter(({ text }) => /^R\d+$/u.test(text))).map(
        ({ text, height, isInverted, margin, frame }) => ({
            text,
            height,
            isInverted,
            margin,
            frame
        })
    )
}

for (const placement of PLACEMENTS) {
    const name = placement.side + ' at ' + placement.turn

    test(`texts of a KiCad part read as in its library, ${name}`, async () => {
        const texts = libraryTexts([
            'F.SilkS',
            'B.SilkS',
            'F.Fab',
            'Dwgs.User',
            'B.Cu',
            'In2.Cu'
        ])
        const documents = await openKicadBoard(texts, placement)
        const result = await FakePartDocuments.export('kicad', documents)

        assert.deepEqual(sorted(kicadTexts(result)), sorted(texts))
    })

    test(`notes and copper texts of a KiCad part reach Altium, ${name}`, async () => {
        const texts = libraryTexts(Object.keys(NOTE_LAYERS))
        const documents = await openKicadBoard(texts, placement)
        const result = await FakePartDocuments.export('altium', documents)

        assert.deepEqual(
            sorted(altiumTexts(result)),
            texts.map((text) => {
                const [x, y] = turned(
                    text.isMirrored ? -KICAD_ROOM : KICAD_ROOM,
                    KICAD_FEET,
                    text.angle
                )
                return {
                    ...text,
                    layer: NOTE_LAYERS[text.layer],
                    x: Number((text.x + x).toFixed(3)) + 0,
                    y: Number((text.y + y).toFixed(3)) + 0
                }
            })
        )
    })

    test(`texts of an Altium part read as in its library, ${name}`, async () => {
        const texts = libraryTexts(Object.keys(ALTIUM_LAYERS.top))
        const documents = await openAltiumBoard(texts, placement)
        const kicad = await FakePartDocuments.export('kicad', documents)
        const altium = await FakePartDocuments.export('altium', documents)
        const on = (layers) =>
            texts.map((text) => ({ ...text, layer: layers[text.layer] }))

        assert.deepEqual(
            sorted(kicadTexts(kicad)),
            on({
                own: 'F.SilkS',
                opposite: 'B.SilkS',
                copper: 'F.Cu',
                oppositeCopper: 'B.Cu'
            })
        )
        assert.deepEqual(sorted(altiumTexts(altium)), on(ALTIUM_LAYERS.top))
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

test('hidden texts do not appear in Altium libraries', async () => {
    const at = (text, layer, hide) =>
        `(fp_text user "${text}" (at 0 0 0) (layer "${layer}") ${hide}
            (effects (font (size 1 1) (thickness 0.15))))`
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                more: ['F.Cu', 'F.SilkS', 'Dwgs.User']
                    .flatMap((layer, index) => [
                        at('R' + index, layer, ''),
                        at('R9' + index, layer, '(hide yes)')
                    ])
                    .join(' ')
            })
        ])
    })
    const result = await FakePartDocuments.export('altium', documents)

    assert.deepEqual(
        sorted(altiumTexts(result)).map(({ text, layer }) => [text, layer]),
        [
            ['R0', 1],
            ['R1', 33],
            ['R2', 68]
        ]
    )
})

test('notes and copper texts of CircuitJSON reach both exports', async () => {
    const place = { x: 40, y: 30 }
    const owned = { pcb_component_id: 'pcb_u1' }
    const copper = (index, layer) => ({
        type: 'pcb_copper_text',
        pcb_copper_text_id: 'text_' + index,
        ...owned,
        text: 'R' + index,
        layer,
        font: 'tscircuit2024',
        font_size: 1,
        // Holes in a filled frame.
        is_knockout: layer === 'inner1',
        anchor_position: place,
        anchor_alignment: 'center'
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
                center: place,
                width: 5,
                height: 3,
                rotation: 0,
                layer: 'top'
            },
            copper(0, 'top'),
            copper(1, 'bottom'),
            copper(2, 'inner1'),
            {
                type: 'pcb_note_text',
                pcb_note_text_id: 'note_1',
                ...owned,
                text: 'R3',
                font: 'tscircuit2024',
                font_size: 1,
                anchor_position: place,
                anchor_alignment: 'center'
            }
        ])
    })
    const kicad = await FakePartDocuments.export('kicad', documents)
    const result = await FakePartDocuments.export('altium', documents)

    assert.deepEqual(
        sorted(kicadTexts(kicad)).map((text) => [text.layer, text.isMirrored]),
        [
            ['F.Cu', false],
            ['B.Cu', true],
            ['In1.Cu', false],
            ['F.Fab', false]
        ]
    )
    assert.deepEqual(
        children(kicad.tree('kicad/LAND.kicad_mod'), 'fp_text')
            .filter((node) => child(node, 'layer').includes('knockout'))
            .map((node) => node[2]),
        ['R2']
    )
    assert.deepEqual(
        sorted(altiumTexts(result)).map((text) => [
            text.layer,
            text.isMirrored
        ]),
        [
            [1, false],
            [32, true],
            [2, false],
            [68, false]
        ]
    )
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
        places.push(texts.find(({ text }) => text === 'NOTE').x * MILLIMETERS)
    }

    // Four letters of Altium Designer are 22 sixths of their height wide.
    assert.ok(Math.abs(places[0] - KICAD_ROOM) < 0.001)
    // The room behind an `E` is a step of the font smaller.
    assert.ok(Math.abs(places[1] + KICAD_ROOM - 1 / 21 + 22 / 6) < 0.001)
})

/**
 * Lists inverted texts of a footprint: filled areas with a size of their own
 * that hold the text at each of nine points, and areas around the letters.
 * @returns {object[]} Texts like those of a library.
 */
function invertedTexts() {
    return ['own', 'copper'].flatMap((layer, side) =>
        Array.from({ length: 11 }, (_, index) => ({
            text: 'R' + (side * 11 + index),
            layer,
            x: (index % 4) - 2,
            y: Math.floor(index / 4) - 1,
            angle: ANGLES[index % 4],
            isMirrored: index % 2 === 1,
            ...(index < 9
                ? { frame: { width: 120, height: 60, point: index + 1 } }
                : { margin: (index - 9) * 12 })
        }))
    )
}

for (const placement of PLACEMENTS) {
    const name = placement.side + ' at ' + placement.turn

    test(`inverted texts of an Altium part stay as they are, ${name}`, async () => {
        const texts = invertedTexts()
        const documents = await openAltiumBoard(texts, placement)
        const result = await FakePartDocuments.export('altium', documents)

        assert.deepEqual(
            sorted(altiumTexts(result)),
            texts.map(({ layer, margin, frame, ...text }) => ({
                ...text,
                layer: ALTIUM_LAYERS.top[layer]
            }))
        )
        assert.deepEqual(
            altiumAreas(result),
            texts.map(({ text, margin = 0, frame = null }) => ({
                text,
                height: 40,
                isInverted: true,
                margin,
                frame
            }))
        )
    })
}

test('inverted texts of a KiCad part stay inverted in both exports', async () => {
    const at = (text, layer, more) =>
        `(fp_text user "${text}" (at 0 0 0) (layer "${layer}"${more})
            (effects (font (size 1 1) (thickness 0.18))))`
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                more: ['F.Cu', 'F.SilkS']
                    .flatMap((layer, index) => [
                        at('R' + index * 2, layer, ' knockout'),
                        at('R' + (index * 2 + 1), layer, '')
                    ])
                    .join(' ')
            })
        ])
    })
    const kicad = await FakePartDocuments.export('kicad', documents)
    const result = await FakePartDocuments.export('altium', documents)
    const areas = altiumAreas(result)

    assert.deepEqual(
        children(kicad.tree('kicad/LAND.kicad_mod'), 'fp_text')
            .filter((node) => child(node, 'layer').includes('knockout'))
            .map((node) => node[2]),
        ['R0', 'R2']
    )
    assert.deepEqual(
        areas.map(({ text, isInverted }) => [text, isInverted]),
        [
            ['R0', true],
            ['R1', false],
            ['R2', true],
            ['R3', false]
        ]
    )
    // Letters of Arial take 64 percent of their height, those of KiCad all.
    const [inverted, plain] = areas
    assert.ok(Math.abs(plain.height * MILLIMETERS - 1) < 0.001)
    assert.ok(Math.abs(inverted.height * MILLIMETERS - 1.56) < 0.001)
    // KiCad fills a ninth of the height around the drawn letters.
    assert.ok(Math.abs(inverted.margin * MILLIMETERS - (1 / 9 + 0.09)) < 0.001)
})
