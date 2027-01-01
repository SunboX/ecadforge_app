import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyGeometryBuilder } from 'pcb-scene3d-viewer/scene3d'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { covers } from '../helpers/AssemblyExportTriangles.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'

const MIL = 0.0254
const BOARD = { width: 40, height: 20 }
/** Number that native drawings without a part name as their owner. */
const NO_PART = 0xffff

/**
 * Writes a KiCad board of 40 by 20 mm with covered copper on both faces. It
 * draws on its mask layers itself, and so does a footprint at 15 mm.
 * @returns {ArrayBuffer}
 */
function kicadBoard() {
    const pour = (layer) =>
        `(zone (net 1) (net_name "A") (layer "${layer}") (hatch edge 0.5) (fill yes)
         (polygon (pts (xy 2 2) (xy 38 2) (xy 38 18) (xy 2 18)))
         (filled_polygon (layer "${layer}") (pts (xy 2 2) (xy 38 2) (xy 38 18) (xy 2 18))))`
    const source = `(kicad_pcb (version 20240108) (generator "made")
(general (thickness 1.6))
(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
(net 0 "") (net 1 "A")
(gr_rect (start 0 0) (end 40 20) (stroke (width 0.05) (type solid)) (fill none) (layer "Edge.Cuts"))
${pour('F.Cu')}${pour('B.Cu')}
(gr_poly (pts (xy 5 5) (xy 10 5) (xy 10 10) (xy 5 10)) (stroke (width 0) (type solid)) (fill solid) (layer "F.Mask"))
(gr_line (start 20 14) (end 30 14) (stroke (width 1) (type solid)) (layer "F.Mask"))
(gr_rect (start 25 5) (end 30 10) (stroke (width 0) (type solid)) (fill solid) (layer "B.Mask"))
(footprint "made:spreader" (layer "F.Cu") (at 15 5)
 (fp_rect (start 0 0) (end 3 5) (stroke (width 0) (type solid)) (fill solid) (layer "F.Mask"))))`
    return new TextEncoder().encode(source).buffer
}

/**
 * Writes the same board in the native format, which counts up from the lower
 * left corner.
 * @returns {ArrayBuffer}
 */
function altiumBoard() {
    const place = ([x, y]) => [x / MIL, (BOARD.height - y) / MIL]
    const fill = (layer, owner, ...corners) =>
        FakeNativePcbDrawings.fill({ layer, owner }, corners.map(place), 0)
    return createNativePcbBuffer(
        [
            {
                designator: 'H1',
                footprint: 'SPREADER',
                pads: [{ name: '1', x: 100, y: 100 }]
            }
        ],
        {
            outline: [
                [0, 20],
                [40, 20],
                [40, 0],
                [0, 0]
            ]
                .map(place)
                .map(([x, y]) => ({ x, y })),
            records: {
                Fills6: [
                    fill(1, NO_PART, [2, 2], [38, 18]),
                    fill(32, NO_PART, [2, 2], [38, 18]),
                    fill(38, NO_PART, [25, 5], [30, 10]),
                    fill(37, 0, [15, 5], [18, 10])
                ],
                Regions6: [
                    FakeNativePcbDrawings.region(
                        { layer: 37, owner: NO_PART },
                        [
                            [5, 5],
                            [10, 5],
                            [10, 10],
                            [5, 10]
                        ].map(place)
                    )
                ],
                Tracks6: [
                    FakeNativePcbDrawings.track(
                        { layer: 37, owner: NO_PART, width: 1 / MIL },
                        [
                            [20, 14],
                            [30, 14]
                        ].map(place)
                    )
                ]
            }
        }
    )
}

/**
 * Opens a board and exports its bodies.
 * @param {string} fileName File name.
 * @param {ArrayBuffer} content File.
 * @returns {Promise<(side: 'top' | 'bottom', x: number, y: number) => boolean[]>} Tells for each copper body at a place in millimeters from the upper left corner whether it is bare.
 */
async function copperOf(fileName, content) {
    const scene = await EcadScene3dService.prepare(
        EcadParserService.parseArrayBuffer(fileName, content)
    )
    const { meshes } = await PcbAssemblyGeometryBuilder.build(scene, {
        includeModels: false
    })
    return (side, x, y) => {
        const point = [
            (x - BOARD.width / 2) / MIL,
            (BOARD.height / 2 - y) / MIL
        ]
        return meshes
            .filter(
                ({ name, faces, vertices }) =>
                    name.startsWith('copper-' + side) &&
                    faces.some((face) =>
                        face.slice(2).some((_, index) =>
                            covers(
                                [0, index + 1, index + 2].map((corner) =>
                                    vertices[face[corner]].slice(0, 2)
                                ),
                                point
                            )
                        )
                    )
            )
            .map(({ name }) => name.includes('-bare-'))
    }
}

for (const [format, fileName, content] of [
    ['KiCad', 'made.kicad_pcb', kicadBoard],
    ['Altium', 'made.PcbDoc', altiumBoard]
]) {
    test(`copper is bare where ${format} boards draw into their solder mask`, async () => {
        const copperAt = await copperOf(fileName, content())
        const top = (x, y) => copperAt('top', x, y)
        const bottom = (x, y) => copperAt('bottom', x, y)

        // An area, a line, and the area of a part.
        assert.deepEqual(top(7.1, 7.3), [true])
        assert.deepEqual(top(25.1, 14.3), [true])
        assert.deepEqual(top(16.1, 7.3), [true])
        // Beside them the mask stays closed.
        assert.deepEqual(top(12.1, 7.3), [false])
        assert.deepEqual(top(25.1, 14.8), [false])
        // Each layer opens its own side.
        assert.deepEqual(top(27.1, 7.3), [false])
        assert.deepEqual(bottom(27.1, 7.3), [true])
        assert.deepEqual(bottom(7.1, 7.3), [false])
    })
}
