import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbLibModelParser,
    PcbLibStreamExtractor
} from 'altium-toolkit/extensions'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254

/** Layers of the made-up drawings in KiCad and their layer in Altium. */
const LAYERS = new Map([
    ['Dwgs.User', 68],
    ['Cmts.User', 67],
    ['Eco1.User', 66],
    ['Eco2.User', 65],
    ['User.3', 59],
    ['Margin', 68],
    ['F.Mask', 37],
    ['B.Paste', 36]
])

/**
 * Writes the drawings of the made-up part on one layer. A part on the bottom
 * is stored as seen through the board, with its layers on the other side.
 * @param {string} layer Layer in the library.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {string}
 */
function drawings(layer, isBottom) {
    const other = { F: 'B', B: 'F' }
    const own = isBottom
        ? layer.replace(/^[FB](?=\.)/u, (side) => other[side])
        : layer
    const xy = (x, y) => `${x} ${isBottom ? -y : y}`
    const style = (fill) =>
        `(stroke (width 0.2) (type solid)) (fill ${fill}) (layer "${own}")`
    return `(fp_line (start ${xy(-3, 1)}) (end ${xy(3, 2)}) ${style('no')})
        (fp_circle (center ${xy(5, 1)}) (end ${xy(6, 1)}) ${style('no')})
        (fp_circle (center ${xy(5, 4)}) (end ${xy(6, 4)}) ${style('yes')})
        (fp_poly (pts (xy ${xy(-6, 1)}) (xy ${xy(-4, 1)}) (xy ${xy(-4, 3)})) ${style('yes')})`
}

/**
 * Exports the made-up part and returns one file of it.
 * @param {string} format Target format.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @param {RegExp} name Pattern of the path.
 * @returns {Promise<{ result: object, path: string }>}
 */
async function exported(format, isBottom, name) {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                isBottom,
                more: [...LAYERS.keys()]
                    .map((layer) => drawings(layer, isBottom))
                    .join('\n')
            })
        ])
    })
    const result = await FakePartDocuments.export(format, documents)
    return { result, path: result.paths.find((path) => name.test(path)) }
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

for (const isBottom of [false, true]) {
    const side = isBottom ? 'bottom' : 'top'

    test(
        'KiCad footprints keep lines and areas of notes: ' + side,
        async () => {
            const { result, path } = await exported(
                'kicad',
                isBottom,
                /\.kicad_mod$/u
            )
            const root = result.tree(path)
            const on = (name, layer) =>
                children(root, name).filter(
                    (node) => child(node, 'layer')[1] === layer
                )
            const place = (node, name) => child(node, name).slice(1).map(Number)

            for (const layer of LAYERS.keys()) {
                const [line, ...lines] = on('fp_line', layer)
                const circles = on('fp_circle', layer)
                const [area, ...areas] = on('fp_poly', layer)

                assert.equal(lines.length + areas.length, 0, layer)
                assertLengths(
                    [...place(line, 'start'), ...place(line, 'end')],
                    [-3, 1, 3, 2],
                    layer
                )
                assertLengths(
                    circles.flatMap((node) => place(node, 'center')),
                    [5, 1, 5, 4],
                    layer
                )
                assert.deepEqual(
                    [...circles, area].map((node) => child(node, 'fill')[1]),
                    ['none', 'solid', 'solid'],
                    layer
                )
            }
        }
    )

    test(
        'Altium footprints keep lines and areas of notes: ' + side,
        async () => {
            const { result, path } = await exported(
                'altium',
                isBottom,
                /\.PcbLib$/u
            )
            const { pcbLibrary } = PcbLibModelParser.parse(
                'made.PcbLib',
                PcbLibStreamExtractor.extractFromArrayBuffer(
                    result.bytes(path).slice().buffer
                )
            )
            const [footprint] = pcbLibrary.footprints

            for (const layerId of new Set(LAYERS.values())) {
                const count = [...LAYERS.values()].filter(
                    (value) => value === layerId
                ).length
                const on = (items) =>
                    items.filter((item) => item.layerId === layerId)
                const [open, disc, ...others] = on(footprint.arcs)
                const sizes = ({ x, y, radius, width }) =>
                    [x, y, radius + width / 2].map(
                        (value) => value * MILLIMETERS
                    )

                assert.equal(others.length, 2 * (count - 1))
                assert.equal(on(footprint.regions).length, count)
                assert.ok(on(footprint.tracks).length >= count)
                assertLengths(sizes(open), [5, -1, 1.1], 'circle')
                // The line of a filled circle lies around the area.
                assertLengths(sizes(disc), [5, -4, 1.1], 'filled circle')
                assert.ok(disc.width / 2 >= disc.radius - 0.01)
            }
        }
    )
}
