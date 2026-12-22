import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbLibModelParser,
    PcbLibStreamExtractor
} from 'altium-toolkit/extensions'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MILLIMETERS = 0.0254

/** Place of the part on the fake board. */
const PLACE = [100, 100]

/** Layers by the side of the part: overlay, paste, and a mechanical layer. */
const LAYERS = {
    top: { overlay: 33, paste: 35, note: 59 },
    bottom: { overlay: 34, paste: 36, note: 59 }
}

/** The uneven drawing of the fake footprint in mil, as a library shows it. */
const DRAWING = {
    line: [
        [-60, -20],
        [40, -20]
    ],
    note: [
        [10, 0],
        [10, 70]
    ],
    arc: { center: [20, 10], radius: 30, angles: [300, 45] },
    circle: { center: [-40, 30], radius: 8 },
    fill: [
        [50, 20],
        [80, 60]
    ],
    region: [
        [-90, 0],
        [-70, 0],
        [-70, 50]
    ]
}

/**
 * Opens a fake native Altium board that shows the drawing.
 * @param {'top' | 'bottom'} side Side of the part.
 * @param {number} rotation Angle of the part in degrees.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function openPart(side, rotation) {
    const mirror = side === 'bottom' ? -1 : 1
    const layers = LAYERS[side]
    const radians = (rotation * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    // A part on the bottom is seen through the board.
    const placed = ([x, y]) => [
        PLACE[0] + mirror * x * cos - y * sin,
        PLACE[1] + mirror * x * sin + y * cos
    ]
    const angle = (value) => (mirror < 0 ? 180 - value : value) + rotation
    const { arc, circle, fill } = DRAWING
    const angles = arc.angles.map(angle)
    const overlay = { layer: layers.overlay }
    // Altium Designer turns a fill around its center.
    const center = placed(
        fill[0].map((value, axis) => (value + fill[1][axis]) / 2)
    )
    const half = fill[0].map((value, axis) => (fill[1][axis] - value) / 2)
    const records = {
        Tracks6: [
            FakeNativePcbDrawings.track(overlay, DRAWING.line.map(placed)),
            FakeNativePcbDrawings.track(
                { layer: layers.note, width: 4 },
                DRAWING.note.map(placed)
            )
        ],
        Arcs6: [
            FakeNativePcbDrawings.arc(
                overlay,
                placed(arc.center),
                arc.radius,
                mirror < 0 ? angles.reverse() : angles
            ),
            FakeNativePcbDrawings.arc(
                overlay,
                placed(circle.center),
                circle.radius,
                [0, 360]
            )
        ],
        Fills6: [
            FakeNativePcbDrawings.fill(
                overlay,
                [
                    center.map((value, axis) => value - half[axis]),
                    center.map((value, axis) => value + half[axis])
                ],
                rotation
            )
        ],
        Regions6: [
            FakeNativePcbDrawings.region(
                { layer: layers.paste },
                DRAWING.region.map(placed)
            )
        ]
    }
    const pads = [{ name: '1', x: PLACE[0], y: PLACE[1] }]
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [{ designator: 'U1', footprint: 'LAND', side, rotation, pads }],
                { records }
            )
        )
    })
}

/**
 * Exports the part and returns one file of it.
 * @param {string} format Target format.
 * @param {object[]} documents Opened documents.
 * @param {RegExp} name Pattern of the path.
 * @returns {Promise<{ result: object, path: string }>}
 */
async function exported(format, documents, name) {
    const result = await FakePartDocuments.export(format, documents)
    return { result, path: result.paths.find((path) => name.test(path)) }
}

/**
 * Compares places without their order and up to a hundredth of a mil.
 * @param {number[][]} actual Places in mil.
 * @param {number[][]} expected Places in mil.
 * @param {string} message Message of a failure.
 * @returns {void}
 */
function assertPlaces(actual, expected, message) {
    assert.equal(actual.length, expected.length, message)
    for (const place of expected) {
        assert.ok(
            actual.some(
                (other) =>
                    Math.hypot(place[0] - other[0], place[1] - other[1]) < 0.01
            ),
            message + ': ' + JSON.stringify([place, actual])
        )
    }
}

/**
 * Returns the corners of the upright fill of the drawing.
 * @returns {number[][]}
 */
function fillCorners() {
    const [[left, bottom], [right, top]] = DRAWING.fill
    return [
        [left, bottom],
        [right, bottom],
        [right, top],
        [left, top]
    ]
}

/**
 * Returns the place on a circle.
 * @param {{ center: number[], radius: number }} circle Circle in mil.
 * @param {number} angle Angle in degrees.
 * @returns {number[]}
 */
function placeAt({ center, radius }, angle) {
    const radians = (angle * Math.PI) / 180
    return [
        center[0] + radius * Math.cos(radians),
        center[1] + radius * Math.sin(radians)
    ]
}

for (const side of ['top', 'bottom']) {
    for (const rotation of [0, 90, 30]) {
        const placement = side + ' ' + rotation

        test('KiCad footprints keep the drawing: ' + placement, async () => {
            const { result, path } = await exported(
                'kicad',
                await openPart(side, rotation),
                /^kicad\/[^/]+\.kicad_mod$/u
            )
            const footprint = result.tree(path)
            const child = SExpressionTree.child
            const list = (type, layer) =>
                SExpressionTree.children(footprint, type).filter(
                    (item) => child(item, 'layer')[1] === layer
                )
            // KiCad counts `y` down.
            const place = (item) => [
                Number(item[1]) / MILLIMETERS,
                -Number(item[2]) / MILLIMETERS
            ]
            const ends = (item, ...names) =>
                names.map((name) => place(child(item, name)))
            const width = (item) =>
                Number(child(child(item, 'stroke'), 'width')[1]) / MILLIMETERS

            const [line, ...otherLines] = list('fp_line', 'F.SilkS')
            assert.equal(otherLines.length, 0)
            assertPlaces(ends(line, 'start', 'end'), DRAWING.line, 'line')
            assert.ok(Math.abs(width(line) - 10) < 0.01)
            const [note] = list('fp_line', 'User.3')
            assertPlaces(ends(note, 'start', 'end'), DRAWING.note, 'note')

            const [arc] = list('fp_arc', 'F.SilkS')
            const { angles } = DRAWING.arc
            assertPlaces(
                ends(arc, 'start', 'end'),
                angles.map((angle) => placeAt(DRAWING.arc, angle)),
                'arc'
            )
            assertPlaces(
                ends(arc, 'mid'),
                [placeAt(DRAWING.arc, (angles[0] - 360 + angles[1]) / 2)],
                'middle of the arc'
            )
            const [circle] = list('fp_circle', 'F.SilkS')
            assertPlaces(
                ends(circle, 'center'),
                [DRAWING.circle.center],
                'circle'
            )

            const corners = (item) =>
                child(item, 'pts').slice(1).map(place).slice(0, -1)
            const [region] = list('fp_poly', 'F.Paste')
            assertPlaces(corners(region), DRAWING.region, 'region')
            assert.equal(child(region, 'fill')[1], 'solid')
            assert.equal(width(region), 0)

            const [box] = list('fp_rect', 'F.SilkS')
            const [area] = list('fp_poly', 'F.SilkS')
            const fill = box
                ? ends(box, 'start', 'end')
                : corners(area).slice(0, 4)
            if (box) {
                const [first, second] = fill
                fill.push([first[0], second[1]], [second[0], first[1]])
            }
            assertPlaces(fill, fillCorners(), 'fill')
        })

        test('Altium footprints keep the drawing: ' + placement, async () => {
            const { result, path } = await exported(
                'altium',
                await openPart(side, rotation),
                /\.PcbLib$/u
            )
            const bytes = result.bytes(path)
            const { pcbLibrary } = PcbLibModelParser.parse(
                'made.PcbLib',
                PcbLibStreamExtractor.extractFromArrayBuffer(
                    bytes.slice().buffer
                )
            )
            const [footprint] = pcbLibrary.footprints
            const on = (items, layer) =>
                items.filter(({ layerId }) => layerId === layer)
            const ends = ({ x1, y1, x2, y2 }) => [
                [x1, y1],
                [x2, y2]
            ]

            const [line, ...otherLines] = on(footprint.tracks, 33)
            assert.equal(otherLines.length, 0)
            assertPlaces(ends(line), DRAWING.line, 'line')
            const [note] = on(footprint.tracks, 59)
            assertPlaces(ends(note), DRAWING.note, 'note')

            const arcs = on(footprint.arcs, 33)
            assert.equal(arcs.length, 2)
            const circle = arcs.find(({ radius }) => radius < 10)
            const arc = arcs.find(({ radius }) => radius > 10)
            assertPlaces(
                [[arc.x, arc.y]],
                [DRAWING.arc.center],
                'center of the arc'
            )
            for (const [index, name] of ['startAngle', 'endAngle'].entries()) {
                const away = Math.abs(arc[name] - DRAWING.arc.angles[index])
                assert.ok(away < 0.05, name + ' ' + arc[name])
            }
            assertPlaces(
                [[circle.x, circle.y]],
                [DRAWING.circle.center],
                'circle'
            )

            const corners = ({ points }) => points.map(({ x, y }) => [x, y])
            const [region] = on(footprint.regions, 35)
            assertPlaces(corners(region), DRAWING.region, 'region')
            const [box] = on(footprint.fills, 33)
            const [area] = on(footprint.regions, 33)
            assertPlaces(
                box
                    ? [...ends(box), [box.x1, box.y2], [box.x2, box.y1]]
                    : corners(area),
                fillCorners(),
                'fill'
            )
        })
    }
}
