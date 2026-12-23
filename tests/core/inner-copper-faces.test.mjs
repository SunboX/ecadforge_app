import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS as READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'

const LAYERS = ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']
const CELL = 10
const WIDTH = LAYERS.length * CELL
const HEIGHT = 2 * CELL
const MIL_PER_MM = 1000 / 25.4

/**
 * Opens an invented KiCad board with a zone and a pad on every copper layer. Every layer
 * has a column of its own, with the zone above the pad.
 * @returns {object} Document model.
 */
function madeBoard() {
    const copper = LAYERS.map((layer, column) => {
        const left = column * CELL
        const outline =
            `(pts (xy ${left + 2} 2) (xy ${left + 8} 2)` +
            ` (xy ${left + 8} 8) (xy ${left + 2} 8))`
        return (
            ` (zone (net 1) (net_name "N") (layer "${layer}") (hatch edge 0.5)` +
            ' (connect_pads (clearance 0.2)) (min_thickness 0.2) (fill yes)' +
            ` (polygon ${outline})` +
            ` (filled_polygon (layer "${layer}") ${outline}))` +
            ` (footprint "Made:Pad" (layer "F.Cu") (at ${left + 5} 15)` +
            ` (property "Reference" "U${column}" (at 0 0)` +
            ' (layer "F.SilkS") (hide yes))' +
            ' (pad "1" smd rect (at 0 0) (size 4 2)' +
            ` (layers "${layer}") (net 1 "N")))`
        )
    })
    const source =
        '(kicad_pcb (version 20241229) (generator "pcbnew")' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (4 "In1.Cu" signal) (6 "In2.Cu" signal)' +
        ' (2 "B.Cu" signal) (25 "Edge.Cuts" user)) (net 0 "") (net 1 "N")' +
        ` (gr_rect (start 0 0) (end ${WIDTH} ${HEIGHT})` +
        ' (stroke (width 0.05) (type solid)) (fill no) (layer "Edge.Cuts"))' +
        copper.join('') +
        ')'

    return EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Tells which columns the outermost copper of one face covers in the middle of a row. The
 * point lies beside the edges that triangles share there.
 * @param {number[][][]} triangles Triangles of the file, with the board around the origin.
 * @param {1 | -1} up Direction the face looks to.
 * @param {number} row Row of the cells.
 * @returns {number[]}
 */
function coveredColumns(triangles, up, row) {
    let height = -Infinity
    for (const corner of triangles.flat()) {
        height = Math.max(height, corner[1] * up)
    }
    // The face of the board lies 0.056 mm below its copper.
    const faces = triangles
        .filter((triangle) =>
            triangle.every(([, y]) => Math.abs(y * up - height) < 0.02)
        )
        .map((triangle) =>
            triangle.map(([x, , z]) => [x + WIDTH / 2, z + HEIGHT / 2])
        )
    return LAYERS.map((_, column) => column).filter((column) =>
        faces.some((face) =>
            covers(face, [(column + 0.5) * CELL + 0.02, (row + 0.5) * CELL])
        )
    )
}

test('the 3D view shows zones and pads of the outer layers only, each on its face', () => {
    const { detail } = EcadScene3dService.build(madeBoard())
    const column = (x) => Math.floor(x / MIL_PER_MM / CELL)

    assert.deepEqual(
        detail.polygons.map(({ layerId, points }) => [
            layerId,
            column(Math.min(...points.map((point) => point.x ?? point[0])))
        ]),
        [
            [1, 0],
            [32, 3]
        ]
    )
    assert.deepEqual(
        detail.pads.map((pad) => [
            column(pad.x),
            pad.sizeTopX > 0,
            pad.sizeBottomX > 0
        ]),
        [
            [0, true, false],
            [3, false, true]
        ]
    )
})

for (const format of Object.keys(READERS)) {
    test(`exported ${format.toUpperCase()} files hold no copper of inner layers on their faces`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: madeBoard(),
            renderFallbackBodies: false
        })
        const triangles = await READERS[format](new Uint8Array(bytes))

        for (const [up, column] of [
            [1, 0],
            [-1, 3]
        ]) {
            assert.deepEqual(coveredColumns(triangles, up, 0), [column])
            assert.deepEqual(coveredColumns(triangles, up, 1), [column])
        }
    })
}
