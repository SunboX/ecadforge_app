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

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254

/** Dark modules of the QR code for the letter A. */
const DARK_MODULES = 236

/** Copper layers of KiCad as a library names them, and their layer in Altium. */
const LAYERS = new Map([
    ['F.Cu', 1],
    ['In1.Cu', 2],
    ['In2.Cu', 3],
    ['B.Cu', 32]
])

/** Copper layers of a board with four layers as seen from below. */
const FROM_BELOW = {
    'F.Cu': 'B.Cu',
    'In1.Cu': 'In2.Cu',
    'In2.Cu': 'In1.Cu',
    'B.Cu': 'F.Cu'
}

/**
 * Writes the copper of the made-up KiCad part on one layer. A part on the
 * bottom is stored as seen through the board, with its layers on the other side.
 * @param {string} layer Layer in the library.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {string}
 */
function drawings(layer, isBottom) {
    const xy = (x, y) => `${x} ${isBottom ? -y : y}`
    const style = (width, fill) =>
        `(stroke (width ${width}) (type solid)) (fill ${fill})
            (layer "${isBottom ? FROM_BELOW[layer] : layer}")`
    return `(fp_line (start ${xy(-3, 1)}) (end ${xy(3, 2)}) ${style(0.2, 'no')})
        (fp_arc (start ${xy(4, 7)}) (mid ${xy(5, 6)}) (end ${xy(6, 7)}) ${style(0.2, 'no')})
        (fp_circle (center ${xy(5, 1)}) (end ${xy(6, 1)}) ${style(0.2, 'no')})
        (fp_circle (center ${xy(5, 4)}) (end ${xy(6, 4)}) ${style(0.2, 'yes')})
        (fp_poly (pts (xy ${xy(-6, 1)}) (xy ${xy(-4, 1)}) (xy ${xy(-4, 3)})) ${style(0, 'yes')})`
}

/**
 * Opens a made-up KiCad board with four layers and one part.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {Promise<object[]>}
 */
async function openKicadPart(isBottom) {
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(
            [
                FakePartDocuments.footprint({
                    isBottom,
                    more: [...LAYERS.keys()]
                        .map((layer) => drawings(layer, isBottom))
                        .join('\n')
                })
            ],
            2
        )
    })
}

/**
 * Opens a made-up native Altium board. Its part draws an arc, a circle, a fill,
 * and a region on copper. On the bottom it is seen through the board.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {Promise<object[]>}
 */
async function openAltiumPart(isBottom) {
    const at = (x, y) => [100 + (isBottom ? -x : x), 100 + y]
    const place = { layer: isBottom ? 32 : 1, width: 8 }
    const [x, y] = at(0, 0)
    const { arc, fill, region } = FakeNativePcbDrawings
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [
                    {
                        designator: 'U1',
                        footprint: 'LAND',
                        side: isBottom ? 'bottom' : 'top',
                        pads: [{ name: '1', x, y, sizes: [40] }]
                    }
                ],
                {
                    records: {
                        Arcs6: [
                            arc(
                                place,
                                at(100, 0),
                                50,
                                isBottom ? [90, 180] : [0, 90]
                            ),
                            arc(place, at(300, 0), 50, [0, 360])
                        ],
                        Fills6: [fill(place, [at(-100, 0), at(-60, 80)], 0)],
                        Regions6: [
                            region(place, [at(0, 100), at(90, 100), at(0, 160)])
                        ]
                    }
                }
            )
        )
    })
}

/**
 * Exports the part as a KiCad footprint and lists its copper.
 * @param {object[]} documents Opened documents.
 * @returns {Promise<(type: string, layer: string) => { node: Array, place: (name: string) => number[], fill: string | undefined, width: number }[]>}
 */
async function kicadCopper(documents) {
    const result = await FakePartDocuments.export('kicad', documents)
    const root = result.tree(
        result.paths.find((path) => /^kicad\/[^/]+\.kicad_mod$/u.test(path))
    )
    return (type, layer) =>
        children(root, type)
            .filter((node) => child(node, 'layer')[1] === layer)
            .map((node) => ({
                node,
                place: (name) => child(node, name).slice(1, 3).map(Number),
                fill: child(node, 'fill')?.[1],
                width: Number(child(child(node, 'stroke'), 'width')[1])
            }))
}

/**
 * Exports the part as an Altium footprint.
 * @param {object[]} documents Opened documents.
 * @returns {Promise<(kind: string, layerId: number) => object[]>} Lists the objects of a kind on a layer.
 */
async function altiumCopper(documents) {
    const result = await FakePartDocuments.export('altium', documents)
    const path = result.paths.find((name) => /\.PcbLib$/u.test(name))
    const { pcbLibrary } = PcbLibModelParser.parse(
        'made.PcbLib',
        PcbLibStreamExtractor.extractFromArrayBuffer(
            result.bytes(path).slice().buffer
        )
    )
    const [footprint] = pcbLibrary.footprints
    return (kind, layerId) =>
        footprint[kind].filter((item) => item.layerId === layerId)
}

/**
 * Compares lengths up to a thousandth of a millimeter.
 * @param {number[]} actual Lengths in millimeters.
 * @param {number[]} expected Expected lengths.
 * @param {string} label Name of the case.
 * @returns {void}
 */
function assertLengths(actual, expected, label) {
    assert.equal(actual.length, expected.length, label)
    for (const [index, value] of expected.entries()) {
        assert.ok(
            Math.abs(actual[index] - value) < 0.001,
            `${label}: ${actual} instead of ${expected}`
        )
    }
}

/**
 * Lists the corners of an area without the repeated first one, sorted.
 * @param {{ x: number, y: number }[]} points Corners in mil.
 * @returns {number[]} Coordinates in mil.
 */
function corners(points) {
    return [
        ...new Set(
            points.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`)
        )
    ]
        .sort()
        .flatMap((corner) => corner.split(',').map(Number))
}

for (const isBottom of [false, true]) {
    const side = isBottom ? 'bottom' : 'top'

    test('KiCad footprints keep drawn copper: ' + side, async () => {
        const on = await kicadCopper(await openKicadPart(isBottom))

        for (const layer of LAYERS.keys()) {
            const [line, ...lines] = on('fp_line', layer)
            const [arc, ...arcs] = on('fp_arc', layer)
            const [open, disc, ...circles] = on('fp_circle', layer)
            const [area, ...areas] = on('fp_poly', layer)

            assert.equal([lines, arcs, circles, areas].flat().length, 0, layer)
            assertLengths(
                [...line.place('start'), ...line.place('end'), line.width],
                [-3, 1, 3, 2, 0.2],
                layer
            )
            assertLengths(
                ['start', 'mid', 'end'].flatMap((name) => arc.place(name)),
                [4, 7, 5, 6, 6, 7],
                layer
            )
            assertLengths(
                [...open.place('center'), ...open.place('end'), open.width],
                [5, 1, 6, 1, 0.2],
                layer
            )
            // The line of a filled circle belongs to its area.
            assertLengths(
                [...disc.place('center'), ...disc.place('end'), disc.width],
                [5, 4, 6.1, 4, 0],
                layer
            )
            assert.deepEqual(
                [open.fill, disc.fill, area.fill],
                ['none', 'solid', 'solid'],
                layer
            )
        }
    })

    test('Altium footprints keep drawn KiCad copper: ' + side, async () => {
        const on = await altiumCopper(await openKicadPart(isBottom))
        const millimeters = (...values) =>
            values.map((value) => value * MILLIMETERS)
        const circle = ({ x, y, radius, width }) =>
            millimeters(x, y, radius + width / 2)

        for (const [layer, layerId] of LAYERS) {
            const [line, ...lines] = on('tracks', layerId)
            const arcs = on('arcs', layerId)
            const isFull = (arc) => arc.endAngle - arc.startAngle === 360
            const [open, disc] = arcs.filter(isFull)
            const [arc] = arcs.filter((item) => !isFull(item))

            assert.equal(lines.length, 0, layer)
            assert.equal(arcs.length, 3, layer)
            assert.equal(on('regions', layerId).length, 1, layer)
            assertLengths(
                millimeters(line.x1, line.y1, line.x2, line.y2, line.width),
                [-3, -1, 3, -2, 0.2],
                layer
            )
            assertLengths(circle(arc), [5, -7, 1.1], layer)
            assertLengths([arc.startAngle, arc.endAngle], [0, 180], layer)
            assertLengths(circle(open), [5, -1, 1.1], layer)
            assertLengths(circle(disc), [5, -4, 1.1], layer)
            assert.ok(disc.width / 2 >= disc.radius - 0.01, layer)
        }
    })

    test('KiCad footprints keep drawn Altium copper: ' + side, async () => {
        const on = await kicadCopper(await openAltiumPart(isBottom))
        const mil = (...values) => values.map((value) => value / MILLIMETERS)
        const [arc, ...arcs] = on('fp_arc', 'F.Cu')
        const [circle, ...circles] = on('fp_circle', 'F.Cu')
        const areas = on('fp_poly', 'F.Cu')

        assert.equal(arcs.length + circles.length, 0)
        assert.deepEqual(
            mil(...arc.place('start'), ...arc.place('end'))
                .map(Math.round)
                .map((value) => value + 0)
                .sort((left, right) => left - right),
            [-50, 0, 100, 150]
        )
        assertLengths(
            mil(...circle.place('center'), ...circle.place('end')),
            [300, 0, 350, 0],
            'circle'
        )
        assert.equal(circle.fill, 'none')
        assert.deepEqual(
            areas.map(({ node, fill }) => [
                fill,
                ...corners(
                    child(node, 'pts')
                        .slice(1)
                        .map(([, x, y]) => ({
                            x: x / MILLIMETERS,
                            y: y / MILLIMETERS
                        }))
                )
            ]),
            [
                ['solid', -100, -80, -100, 0, -60, -80, -60, 0],
                ['solid', 0, -100, 0, -160, 90, -100]
            ]
        )
    })

    test('Altium footprints keep drawn copper: ' + side, async () => {
        const on = await altiumCopper(await openAltiumPart(isBottom))
        const [arc, circle, ...arcs] = on('arcs', 1)

        assert.equal(arcs.length, 0)
        assertLengths(
            [arc.x, arc.y, arc.radius, arc.width],
            [100, 0, 50, 8],
            'arc'
        )
        // An angle just below 360 degrees is as good as 0.
        assertLengths(
            [arc.startAngle, arc.endAngle].map((angle) =>
                Math.abs(((angle + 180) % 360) - 180)
            ),
            [0, 90],
            'arc'
        )
        assertLengths(
            [circle.x, circle.y, circle.radius, circle.width],
            [300, 0, 50, 8],
            'circle'
        )
        assert.deepEqual(
            on('regions', 1).map(({ points }) => corners(points)),
            [
                [-100, 0, -100, 80, -60, 0, -60, 80],
                [0, 100, 0, 160, 90, 100]
            ]
        )
    })
}

/**
 * Computes the area of an outline.
 * @param {number[][]} points Corners.
 * @returns {number}
 */
function area(points) {
    return Math.abs(
        points.reduce((sum, [x, y], index) => {
            const [nextX, nextY] = points[(index + 1) % points.length]
            return sum + (x * nextY - nextX * y) / 2
        }, 0)
    )
}

for (const isBottom of [false, true]) {
    const side = isBottom ? 'bottom' : 'top'
    const letter = isBottom ? 'B' : 'F'
    /**
     * Opens a part with a dashed line, a bare line, and a barcode on its copper.
     * @returns {Promise<object[]>}
     */
    const openDetails = () =>
        FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                FakePartDocuments.footprint({
                    isBottom,
                    more: `(fp_line (start 0 5) (end 6 5)
                            (stroke (width 0.2) (type dash)) (layer "${letter}.Cu"))
                        (fp_line (start 0 7) (end 6 7)
                            (stroke (width 0.3) (type solid))
                            (layers "${letter}.Cu" "${letter}.Mask"))
                        (barcode (at 10 10 0) (layer "${letter}.Cu") (size 7 7)
                            (text "A") (text_height 1) (type qr) (ecc_level L)
                            (hide yes) (knockout no))`
                })
            ])
        })
    // Dark modules of the code, each a third of a millimeter wide.
    const codeArea = (count) => count / 9

    test(
        'KiCad footprints keep gaps, bars, and bare copper: ' + side,
        async () => {
            const result = await FakePartDocuments.export(
                'kicad',
                await openDetails()
            )
            const root = result.tree(
                result.paths.find((path) =>
                    /^kicad\/[^/]+\.kicad_mod$/u.test(path)
                )
            )
            const lines = children(root, 'fp_line').map((node) => [
                Number(child(child(node, 'stroke'), 'width')[1]),
                (child(node, 'layers') ?? child(node, 'layer')).slice(1).join()
            ])
            const dark = children(root, 'fp_poly').reduce(
                (sum, node) =>
                    sum +
                    area(
                        children(child(node, 'pts'), 'xy').map((point) =>
                            point.slice(1).map(Number)
                        )
                    ),
                0
            )

            assert.deepEqual(
                lines.filter(([, layers]) => layers.includes('.Cu')),
                [
                    [0.2, 'F.Cu'],
                    [0.2, 'F.Cu'],
                    [0.3, 'F.Cu,F.Mask']
                ]
            )
            assert.ok(Math.abs(dark - codeArea(DARK_MODULES)) < 0.01, `${dark}`)
        }
    )

    test(
        'Altium footprints keep gaps, bars, and bare copper: ' + side,
        async () => {
            const on = await altiumCopper(await openDetails())
            const widths = (layer) =>
                on('tracks', layer)
                    .map(
                        ({ width }) => Math.round(width * MILLIMETERS * 10) / 10
                    )
                    .sort()
            const points = (loop) =>
                loop.map(({ x, y }) => [x * MILLIMETERS, y * MILLIMETERS])
            const regions = on('regions', 1)
            const dark = regions.reduce(
                (sum, region) =>
                    sum +
                    area(points(region.points)) -
                    region.holes.reduce(
                        (holes, hole) => holes + area(points(hole)),
                        0
                    ),
                0
            )

            assert.deepEqual(widths(1), [0.2, 0.2, 0.3])
            // Altium Designer opens the mask with a line on the mask layer.
            assert.deepEqual(widths(37), [0.3])
            assert.ok(regions.some(({ holes }) => holes.length === 1))
            assert.ok(Math.abs(dark - codeArea(DARK_MODULES)) < 0.01, `${dark}`)
        }
    )
}
