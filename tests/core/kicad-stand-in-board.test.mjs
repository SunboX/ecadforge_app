import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dBoardShapeFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { ViewerSidebarOverviewRenderer } from '../../src/ui/ViewerSidebarOverviewRenderer.mjs'
import {
    ASSEMBLY_READERS,
    covers,
    sceneTriangles
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254

/** Middle of the made-up part in millimeters. */
const MIDDLE = [160, 90]

/** Places counted from the middle of the part, and whether a board is there. */
const PLACES = [
    ['middle', [0, 0], true],
    ['slot at the left border', [-9, 0], false],
    ['beside the slot, within the room', [-12.5, 0], true],
    ['room above the pads', [0, -13], true],
    ['corner of the room', [13, 13], true],
    ['beyond the room', [15, 0], false]
]

/**
 * Opens a KiCad file without a board edge. Its part has two pads that reach to
 * 10 mm from the middle, and slots that end at the same place.
 * @returns {Promise<object[]>} Opened documents.
 */
async function openFile() {
    const slot = (x) =>
        `(fp_rect (start ${x - 1} -3) (end ${x + 1} 3)
          (stroke (width 0.05) (type solid)) (fill none) (layer "Edge.Cuts"))`
    const pad = (name, place) =>
        `(pad "${name}" smd rect (at ${place} ${place}) (size 2 2) (layers "F.Cu"))`
    return FakeViewerPage.open({
        'made/loose.kicad_pcb': `(kicad_pcb (version 20241229) (generator "pcbnew")
         (general (thickness 1.6))
         (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user))
         (footprint "Made:Socket" (layer "F.Cu") (at ${MIDDLE.join(' ')})
          (property "Reference" "J1" (at 0 0 0) (layer "F.Fab"))
          ${slot(-9)} ${slot(9)} ${pad(1, -9)} ${pad(2, 9)}))`
    })
}

/**
 * Lists the places where the board is missing or in excess.
 * @param {(place: number[]) => boolean} isBoard Tells whether a view shows a board at a place counted from the middle.
 * @returns {string[]} Names.
 */
const wrongPlaces = (isBoard) =>
    PLACES.filter(([, place, expected]) => isBoard(place) !== expected).map(
        ([name]) => name
    )

test('a KiCad file without an edge shows the same board in 2D and in 3D', async () => {
    const documents = await openFile()
    const app = new FakeBoardApp(documents)
    for (const side of ['top', 'bottom']) {
        app.turn(side)
        assert.deepEqual(
            wrongPlaces(([x, y]) =>
                app.showsBoard(MIDDLE[0] + x, MIDDLE[1] + y)
            ),
            [],
            side
        )
    }

    const { documentModel } = documents[0]
    const { board, detail } = EcadScene3dService.build(documentModel)
    const triangles = PcbScene3dBoardShapeFactory.boardContours(board).flatMap(
        (contour) =>
            sceneTriangles(
                new THREE.Mesh(
                    PcbScene3dBoardShapeFactory.buildGeometry(
                        THREE,
                        contour,
                        detail,
                        (x, y) => ({
                            x: x - board.centerX,
                            y: y - board.centerY
                        })
                    )
                ),
                MM_PER_MIL
            )
    )
    assert.deepEqual(
        wrongPlaces((place) =>
            triangles.some((corners) => covers(corners, place))
        ),
        []
    )
    assert.match(
        ViewerSidebarOverviewRenderer.render(documentModel, (key) => key),
        />28 x 28 mm</u
    )
})

test('exported files hold the board that stands in for a missing edge', async () => {
    const [{ documentModel }] = await openFile()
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
        assert.deepEqual(
            wrongPlaces((place) =>
                triangles.some((corners) => covers(corners, place))
            ),
            [],
            format
        )
    }
})
