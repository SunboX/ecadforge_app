import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dCopperFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers,
    sceneTriangles
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const BOARD_WIDTH = 40
const BOARD_HEIGHT = 30

/** Points of the copper areas in millimeters as the files count them, and how often copper is drawn there. */
const AREAS = [
    ['plane', [4.1, 15.3], 1],
    ['ring of a via in the plane', [6.45, 6.1], 1],
    ['hole of a via in the plane', [6.05, 6.1], 0],
    ['via on the edge, in the plane', [15.55, 14.1], 1],
    ['via on the edge, beside the plane', [16.45, 14.1], 1],
    ['hole of the via on the edge', [16.05, 14.1], 0],
    ['via without a teardrop', [34.45, 24.1], 1],
    ['via below both teardrops', [34.3, 6.35], 1],
    ['via below one teardrop', [34.5, 5.95], 1],
    ['via beside the teardrops', [33.6, 5.7], 1],
    ['first teardrop', [36, 6.05], 1],
    ['second teardrop', [34.05, 8], 1],
    ['between the teardrops', [35.5, 7.5], 0],
    ['beside the plane', [18, 4], 0]
]

/** Points at the free ends of the bend. */
const BEND = [
    ['bend', [27.1, 22.1], true],
    ['round start of the bend', [30.1, 14.7], true],
    ['round end of the bend', [19.7, 25.1], true],
    ['corner of the start', [30.45, 14.6], false],
    ['before the start', [30, 14.3], false],
    ['behind the end', [19.3, 25], false]
]

/**
 * Opens the board with covered vias like the app.
 * @returns {Promise<object>} Opened document.
 */
const openTented = async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.tented()
    )
    return documentModel
}

test('Copper areas of a Gerber board that overlap below the solder mask are drawn once in 3D', async () => {
    const { detail } = EcadScene3dService.build(await openTented())
    const copper = sceneTriangles(
        PcbScene3dCopperFactory.buildMaskCoveredGroup(
            THREE,
            detail,
            10,
            -10,
            (x, y) => ({ x, y }),
            { drillDetail: detail, unionCoveredLayerPrimitives: true }
        ),
        1
    )

    for (const side of [1, -1]) {
        // Faces that look away from the board. The scene counts y down from its top edge.
        const faces = copper.filter(
            ([[ax, ay, height], [bx, by], [cx, cy]]) =>
                height * side > 0 &&
                ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) * side > 0
        )
        const drawn = AREAS.map(([name, [x, y]]) => [
            name,
            faces.filter((triangle) =>
                covers(triangle, [
                    x / MM_PER_MIL,
                    (BOARD_HEIGHT - y) / MM_PER_MIL
                ])
            ).length
        ])

        assert.deepEqual(
            drawn,
            AREAS.map(([name, , times]) => [name, times]),
            `side ${side}`
        )
    }
})

for (const format of ['glb', 'wrl', 'step']) {
    test(`Exported ${format} boards keep the round ends of a bend`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: await openTented(),
            sessionAssets: [],
            includeModels: false,
            renderFallbackBodies: false
        })
        const triangles = await ASSEMBLY_READERS[format](new Uint8Array(bytes))

        for (const side of [1, -1]) {
            const heightAt = ([x, y]) => {
                const point = [x - BOARD_WIDTH / 2, BOARD_HEIGHT / 2 - y]
                const heights = triangles
                    .filter((triangle) =>
                        covers(
                            triangle.map(([east, , south]) => [east, south]),
                            point
                        )
                    )
                    .flat()
                    .map(([, height]) => height * side)
                return Math.max(...heights)
            }
            const board = heightAt([22, 4])

            assert.ok(board > 0)
            assert.deepEqual(
                BEND.map(([name, point]) => [
                    name,
                    heightAt(point) > board + 0.001
                ]),
                BEND.map(([name, , isCopper]) => [name, isCopper]),
                `side ${side}`
            )
        }
    })
}
