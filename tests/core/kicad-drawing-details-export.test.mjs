import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'

const WIDTH = 80
const HEIGHT = 40

/** Way from the drawings of the board to those of the parts. */
const PART = 20

const stroke = (type) => `(stroke (width 0.4) (type ${type}))`

/**
 * Writes the drawings of one side. KiCad states dimensions and barcodes by their place on
 * the board, also inside of parts.
 * @param {string} prefix `gr` for a board and `fp` for a part.
 * @param {string} name Layer of the drawings.
 * @param {number} dy Way down of dimensions and barcodes.
 * @returns {string}
 */
function drawings(prefix, name, dy) {
    const layer = `(layer "${name}")`
    const line = (y, type) =>
        `(${prefix}_line (start 4 ${y}) (end 22 ${y}) ${stroke(type)} ${layer})`
    return `${line(3, 'dash')} ${line(5, 'dot')} ${line(7, 'dash_dot')}
        (${prefix}_rect (start 4 10) (end 22 16) ${stroke('dash')} (fill yes) ${layer})
        (${prefix}_rect (start 26 3) (end 32 6) ${stroke('solid')} (fill yes) ${layer})
        (barcode (at 40 ${dy + 8} 0) ${layer} (size 10.5 10.5) (text "A")
            (text_height 1) (type qr) (ecc_level L) (hide yes) (knockout no))
        (dimension (type aligned) ${layer} (pts (xy 54 ${dy + 14}) (xy 74 ${dy + 14}))
            (height -8) (style (thickness 0.4) (arrow_length 1.27)
                (arrow_direction outward) (extension_height 0.5) (extension_offset 0.5)))
        (image (at 64 ${dy + 17}) ${layer} (scale 1) (data "AAAA"))`
}

/**
 * Opens a made-up board.
 * @param {string} items Drawings and parts of the board.
 * @returns {object} Document model.
 */
function open(items) {
    const source = `(kicad_pcb (version 20260206) (generator "pcbnew")
        (general (thickness 1.6)) (paper "A4")
        (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (1 "F.Mask" user) (3 "B.Mask" user)
            (5 "F.SilkS" user) (7 "B.SilkS" user) (25 "Edge.Cuts" user))
        (gr_rect (start 0 0) (end ${WIDTH} ${HEIGHT}) (stroke (width 0.05) (type solid))
            (fill no) (layer "Edge.Cuts"))
        ${items})`

    return EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Opens a made-up board that draws the same on both sides, once itself and once in parts.
 * @param {string} kind Kind of layer, `Cu` or `SilkS`.
 * @returns {object} Document model.
 */
function madeBoard(kind) {
    const sides = ['F', 'B']
    return open(`${sides
        .map((side) => drawings('gr', `${side}.${kind}`, 0))
        .join('')}
        ${sides
            .map(
                (
                    side
                ) => `(footprint "Made:P" (layer "${side}.Cu") (at 0 ${PART})
                    (property "Reference" "${side}1" (at 0 0) (layer "${side}.SilkS")
                        (hide yes))
                    ${drawings('fp', `${side}.${kind}`, PART)})`
            )
            .join('')}`)
}

/** Places that are drawn: dashes, dots, a filled shape up to its line, and the dimension. */
const DRAWN = [
    [6, 3],
    [12, 3],
    [4, 5],
    [6, 7],
    [10, 7],
    [6, 10],
    [29, 4.5],
    [25.9, 4.5],
    [64, 6],
    [54, 10],
    [74, 10]
]

/** Places that stay bare: gaps, the plate of the dashed frame, and an image. */
const BARE = [
    [9.2, 3],
    [4.9, 5],
    [9.2, 7],
    [9.2, 10],
    [13, 13],
    [25.7, 4.5],
    [64, 17]
]

/**
 * Lists the squares of a QR code that every one of them has: three finders with a dark
 * middle and a light ring in a dark ring. Only the bottom right corner has none.
 * @param {number} sign Direction of the code, -1 for one that is read from below.
 * @returns {{ dark: number[][], light: number[][] }}
 */
function finders(sign) {
    const at = (column, row) => [
        40 + sign * ((column - 10) * 0.5),
        8 + (row - 10) * 0.5
    ]
    const corners = [
        [0, 0],
        [14, 0],
        [0, 14]
    ]
    return {
        dark: corners.flatMap(([column, row]) => [
            at(column + 3, row + 3),
            at(column, row + 3)
        ]),
        light: corners.map(([column, row]) => at(column + 1, row + 3))
    }
}

const CASES = Object.keys(ASSEMBLY_READERS).flatMap((format) => [
    [format, 'Cu', 'copper'],
    [format, 'SilkS', 'the silkscreen']
])

for (const [format, kind, name] of CASES) {
    test(`exported ${format.toUpperCase()} files hold dashes, dimensions, and barcodes on ${name}`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: madeBoard(kind),
            renderFallbackBodies: false
        })
        const triangles = await ASSEMBLY_READERS[format](new Uint8Array(bytes))

        for (const up of [1, -1]) {
            let height = -Infinity
            for (const corner of triangles.flat()) {
                height = Math.max(height, corner[1] * up)
            }
            const face = triangles
                .filter((triangle) =>
                    triangle.every(([, y]) => Math.abs(y * up - height) < 0.004)
                )
                .map((triangle) =>
                    triangle.map(([x, , z]) => [x + WIDTH / 2, z + HEIGHT / 2])
                )
            const code = finders(up)
            for (const dy of [0, PART]) {
                const isDrawn = ([x, y]) =>
                    face.some((triangle) => covers(triangle, [x, y + dy]))
                for (const place of DRAWN) {
                    assert.ok(isDrawn(place), `drawn at ${place}, ${up} ${dy}`)
                }
                for (const place of code.dark) {
                    assert.ok(isDrawn(place), `bar at ${place}, ${up} ${dy}`)
                }
                for (const place of [...BARE, ...code.light]) {
                    assert.ok(!isDrawn(place), `bare at ${place}, ${up} ${dy}`)
                }
            }
        }
    })
}

test('the 3D view shows copper bare where a KiCad shape is on the mask layer too', () => {
    const shapes = ['F', 'B'].flatMap((side) =>
        [
            `(layer "${side}.Cu")`,
            `(layers "${side}.Cu" "${side}.Mask")`
        ].flatMap((layers, index) => [
            `(gr_line (start 4 ${3 + index}) (end 22 ${3 + index}) ${stroke('solid')} ${layers})`,
            `(gr_rect (start ${4 + index * 10} 9) (end ${8 + index * 10} 12)
                    (stroke (width 0) (type solid)) (fill yes) ${layers})`
        ])
    )
    const { detail } = EcadScene3dService.build(open(shapes.join('')))
    const opened = (items) =>
        items
            .map(({ layerId, solderMaskOpening }) => [
                layerId,
                solderMaskOpening
            ])
            .sort(([left], [right]) => left - right)
    const expected = [
        [1, false],
        [1, true],
        [32, false],
        [32, true]
    ]

    assert.deepEqual(opened(detail.tracks), expected)
    assert.deepEqual(opened(detail.polygons), expected)
})
