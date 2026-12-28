import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dBoardShapeFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadDocumentSummary } from '../../src/core/ecad/EcadDocumentSummary.mjs'
import { EcadPcbInspectionModel } from '../../src/core/ecad/EcadPcbInspectionModel.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers,
    sceneTriangles
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254

/** Middle of the made-up file with its three boards in millimeters. */
const MIDDLE = [40, 20]

/** Corners of the outlines: a frame with an island, and a board with a window beside it. */
const RECTANGLES = [
    [0, 0, 40, 40],
    [5, 5, 35, 35],
    [12, 12, 28, 28],
    [50, 0, 80, 30],
    [60, 10, 70, 20]
]

/** Places in millimeters, and whether a board is there. */
const PLACES = [
    ['frame', [2, 20], true],
    ['between frame and island', [8, 20], false],
    ['island', [16, 20], true],
    ['drill of the island', [20, 20], false],
    ['between the boards', [45, 15], false],
    ['second board', [55, 15], true],
    ['window of the second board', [65, 15], false],
    ['drill of the second board', [75, 25], false],
    ['below the second board', [65, 35], false]
]

/**
 * Writes a part with one drill.
 * @param {string} name Designator.
 * @param {number} x X coordinate.
 * @param {number} y Y coordinate.
 * @returns {string}
 */
function drill(name, x, y) {
    return `(footprint "Made:Hole" (layer "F.Cu") (at ${x} ${y})
        (property "Reference" "${name}" (at 0 0 0) (layer "F.Fab"))
        (pad "1" thru_hole circle (at 0 0) (size 3 3) (drill 1.5) (layers "*.Cu" "*.Mask")))`
}

/**
 * Opens the made-up file.
 * @returns {Promise<object>} Opened document.
 */
async function openBoards() {
    const edges = RECTANGLES.map(
        ([left, top, right, bottom]) =>
            `(gr_rect (start ${left} ${top}) (end ${right} ${bottom})
              (stroke (width 0.05) (type solid)) (fill none) (layer "Edge.Cuts"))`
    )
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/boards.kicad_pcb': `(kicad_pcb (version 20241229) (generator "pcbnew")
         (general (thickness 1.6))
         (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user))
         ${edges.join('\n')} ${drill('H1', 20, 20)} ${drill('H2', 75, 25)})`
    })
    return documentModel
}

/**
 * Lists the places where a board is missing or in excess.
 * @param {number[][][]} triangles Triangles with their corners counted from the middle of the file.
 * @returns {string[]} Names.
 */
function wrongPlaces(triangles) {
    return PLACES.filter(
        ([, [x, y], expected]) =>
            triangles.some((corners) =>
                covers(
                    corners.map(([right, down]) => [
                        MIDDLE[0] + right,
                        MIDDLE[1] + down
                    ]),
                    [x, y]
                )
            ) !== expected
    ).map(([name]) => name)
}

test('the 3D view shows every board of a KiCad file', async () => {
    const { board, detail } = EcadScene3dService.build(await openBoards())
    const contours = PcbScene3dBoardShapeFactory.boardContours(board)
    const triangles = contours.flatMap((contour) =>
        sceneTriangles(
            new THREE.Mesh(
                PcbScene3dBoardShapeFactory.buildGeometry(
                    THREE,
                    contour,
                    detail,
                    (x, y) => ({ x: x - board.centerX, y: y - board.centerY })
                )
            ),
            MM_PER_MIL
        )
    )

    assert.equal(contours.length, 3)
    assert.deepEqual(wrongPlaces(triangles), [])
})

test('exported files hold every board of a KiCad file', async () => {
    const documentModel = await openBoards()
    const service = new PcbAssemblyExportService({ boardTextureRenderer: null })

    for (const [format, read] of Object.entries(ASSEMBLY_READERS)) {
        const { bytes } = await service.export({
            format,
            documentModel,
            includeModels: false,
            renderFallbackBodies: false
        })
        // Files have their height on the second axis.
        const triangles = (await read(new Uint8Array(bytes))).map((corners) =>
            corners.map(([x, , y]) => [x, y])
        )
        assert.deepEqual(wrongPlaces(triangles), [], format)
    }
})

test('the overview states the size of all boards together', async () => {
    const documentModel = await openBoards()
    const summary = EcadDocumentSummary.resolve(documentModel)
    const { boardOutline } = EcadPcbInspectionModel.resolve(documentModel)
    const size = (...lengths) =>
        lengths.map((length) => Math.round(length * MM_PER_MIL))

    assert.deepEqual(
        size(summary.boardWidthMil, summary.boardHeightMil),
        [80, 40]
    )
    assert.deepEqual(
        size(boardOutline.widthMil, boardOutline.heightMil),
        [80, 40]
    )
    assert.equal(summary.outlineSegmentCount, 12)
    assert.equal(boardOutline.cutouts.length, 2)
})

test('the size of a CircuitJSON file reaches around all of its boards', () => {
    const board = (id, x, width) => ({
        type: 'pcb_board',
        pcb_board_id: id,
        center: { x, y: 0 },
        width,
        height: 10,
        thickness: 1.6,
        num_layers: 2
    })
    const { boardWidthMil, boardHeightMil, outlineSegmentCount } =
        EcadDocumentSummary.resolve([
            board('board_1', 0, 20),
            board('board_2', -30, 10)
        ])

    assert.equal(Math.round(boardWidthMil * MM_PER_MIL), 45)
    assert.equal(Math.round(boardHeightMil * MM_PER_MIL), 10)
    assert.equal(outlineSegmentCount, 8)
})
