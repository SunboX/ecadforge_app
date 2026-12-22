import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'

const WIDTH = 40
const HEIGHT = 30
const MIL = 0.0254

/** An angle, a ring around a free middle, and an area apart from the anchor. */
const ANGLE =
    '(gr_line (start 0 0) (end 5 0) (width 1)) (gr_line (start 5 0) (end 5 4) (width 1))'
const RING =
    '(gr_circle (center 3 0) (end 6 0) (width 1) (fill no)) (gr_line (start 0 0) (end 0.5 0) (width 1))'
const APART =
    '(gr_poly (pts (xy 3 -1) (xy 6 -1) (xy 6 2) (xy 3 2)) (width 0) (fill yes))'

/**
 * Writes a part with one pad of its own shape.
 * @param {string} name Part name.
 * @param {'F' | 'B'} side Side of the part.
 * @param {string} place Place and angle of the part.
 * @param {string} shapes Shapes of the pad.
 * @param {{ angle?: number, drill?: string }} [options] Pad angle on the board and hole.
 * @returns {string}
 */
function part(name, side, place, shapes, { angle = 0, drill = '' } = {}) {
    const kind = drill ? 'thru_hole' : 'smd'
    const layers = drill ? '"*.Cu" "*.Mask"' : `"${side}.Cu" "${side}.Mask"`
    return `(footprint "Made:P" (layer "${side}.Cu") (at ${place})
        (property "Reference" "${name}" (at 0 0) (layer "${side}.SilkS") (hide yes))
        (pad "1" ${kind} custom (at 0 0 ${angle}) (size 1.6 1.6) ${drill}
            (layers ${layers}) (net 1 "NET_A")
            (options (clearance outline) (anchor circle)) (primitives ${shapes})))`
}

/**
 * Opens a made-up board.
 * @param {string[]} parts Parts of the board.
 * @returns {object} Document model.
 */
function open(parts) {
    const source = `(kicad_pcb (version 20240108) (generator "pcbnew")
        (general (thickness 1.6)) (paper "A4")
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user)
            (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
        (net 0 "") (net 1 "NET_A")
        (gr_rect (start 0 0) (end ${WIDTH} ${HEIGHT}) (stroke (width 0.05) (type solid))
            (fill none) (layer "Edge.Cuts"))
        ${parts.join('\n')})`

    return EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/** Places with copper and without on each side, `1` for the top and `-1` for the bottom. */
const EXPECTED = {
    1: {
        copper: [
            [4.4, 5],
            [9, 5],
            [10, 8.5],
            [20, 5],
            [23, 2],
            [26, 5],
            [35.5, 5.5],
            // The turned angle leads up and to the right.
            [32, 23],
            [34.5, 20.2],
            // The drilled ring on both sides.
            [8, 20.6],
            [11, 23]
        ],
        bare: [
            [6, 8],
            [23, 5],
            [32.5, 5.5],
            [30, 20.2],
            [35, 24],
            [8, 20],
            [11, 20],
            [5.4, 20]
        ]
    },
    '-1': {
        copper: [
            [8, 12],
            [10, 15.5],
            [20, 12],
            [23, 15],
            [8, 20.6],
            [11, 23]
        ],
        bare: [
            [6, 15],
            [23, 12],
            [8, 20],
            [11, 20],
            [5.4, 20]
        ]
    }
}

/**
 * Builds the board that all formats are checked with.
 * @returns {object} Document model.
 */
function madeBoard() {
    return open([
        part('U1', 'F', '5 5', ANGLE),
        part('U2', 'F', '20 5', RING),
        part('U3', 'F', '31 5', APART),
        part('U4', 'F', '32 25 90', ANGLE, { angle: 90 }),
        part('U5', 'B', '5 12', ANGLE),
        part('U6', 'B', '20 12', RING),
        part('U7', 'F', '8 20', RING, {
            drill: '(drill 0.8)'
        })
    ])
}

for (const format of Object.keys(ASSEMBLY_READERS)) {
    test(`exported ${format.toUpperCase()} files hold KiCad pads in their own form`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: madeBoard(),
            renderFallbackBodies: false
        })
        const triangles = await ASSEMBLY_READERS[format](new Uint8Array(bytes))

        for (const [direction, { copper, bare }] of Object.entries(EXPECTED)) {
            const up = Number(direction)
            const height = triangles
                .flat()
                .reduce((most, [, y]) => Math.max(most, y * up), -Infinity)
            const face = triangles
                .filter((triangle) =>
                    triangle.every(([, y]) => Math.abs(y * up - height) < 0.004)
                )
                .map((triangle) =>
                    triangle.map(([x, , z]) => [x + WIDTH / 2, z + HEIGHT / 2])
                )
            const isDrawn = (place) =>
                face.some((triangle) => covers(triangle, place))
            for (const place of copper) {
                assert.ok(isDrawn(place), `copper at ${place}, ${direction}`)
            }
            for (const place of bare) {
                assert.ok(!isDrawn(place), `bare at ${place}, ${direction}`)
            }
        }
    })
}

test('the 3D view knows the form of KiCad pads and the place of their holes', () => {
    const { detail } = EcadScene3dService.build(
        open([
            part('U1', 'F', '10 10', ANGLE),
            part('U2', 'F', '20 10', APART, {
                drill: '(drill oval 1.2 0.6 (offset 0.3 0.1))'
            })
        ])
    )
    const [plain, drilled] = detail.pads

    assert.equal(plain.outlineRegions.length, 1)
    assert.ok(Math.abs(plain.sizeTopX * MIL - 6.3) < 0.01)
    assert.ok(Math.abs(plain.sizeTopY * MIL - 5.3) < 0.01)
    assert.equal(drilled.outlineRegions.length, 2)
    assert.ok(Math.abs(drilled.holeDiameter * MIL - 0.6) < 0.001)
    assert.ok(Math.abs(drilled.holeSlotLength * MIL - 1.2) < 0.001)
    assert.ok(Math.abs((drilled.x + drilled.holeOffsetX) * MIL - 20) < 0.01)
})
