import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dSilkscreenFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { covers } from '../helpers/AssemblyExportTriangles.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const BOARD_HEIGHT = 30

/** Points in millimeters as the files count them, and whether they are printed. */
const PLACES = [
    ['area beside the gap', [10, 8], true],
    ['area above the pad', [3, 11], true],
    ['area below the pad', [3, 5], true],
    ['pad on the edge', [2.6, 8], false],
    ['middle of the gap', [6, 8], false],
    ['far side of the gap', [7.8, 8], false],
    ['top of the gap', [6, 9.8], false],
    ['just outside of the gap', [8.2, 8], true],
    ['pad across two sides', [18, 4], false],
    ['free corner', [17.06, 3.06], true],
    ['beside the free corner', [16.94, 3.06], false],
    ['below the free corner', [17.06, 2.94], false],
    ['edge behind the pad', [17.06, 5.5], true],
    ['beside the edge behind the pad', [16.94, 5.5], false],
    ['left end of the narrow area', [5, 20], true],
    ['right end of the narrow area', [15, 20], true],
    ['pad across the narrow area', [10, 20], false],
    ['just beside this pad', [8.7, 20], true]
]

/**
 * Lists the printed triangles of a group in the plane of the board.
 * @param {any} group Group of meshes.
 * @returns {number[][][]} Triangles with corners in mil.
 */
const flatTriangles = (group) => {
    const triangles = []
    group.updateMatrixWorld(true)
    group.traverse((node) => {
        if (!node.isMesh) return
        const { position } = node.geometry.toNonIndexed().attributes
        const corners = Array.from({ length: position.count }, (_, index) => {
            const corner = new THREE.Vector3()
                .fromBufferAttribute(position, index)
                .applyMatrix4(node.matrixWorld)
            return [corner.x, corner.y]
        })
        while (corners.length) triangles.push(corners.splice(0, 3))
    })
    return triangles
}

test('Pads on the edge of a silkscreen area cut nothing but their own place', async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.edged()
    )
    const { silkscreen } = EcadScene3dService.build(documentModel).detail
    const printed = flatTriangles(
        PcbScene3dSilkscreenFactory.buildGroup(
            THREE,
            silkscreen,
            10,
            -10,
            (x, y) => ({ x, y })
        )
    )

    // The scene counts y down from the top edge of the board.
    const wrong = PLACES.filter(([, [x, y], expected]) => {
        const place = [x / MM_PER_MIL, (BOARD_HEIGHT - y) / MM_PER_MIL]
        const isPrinted = printed.some((triangle) => covers(triangle, place))
        return isPrinted !== expected
    }).map(([name]) => name)
    assert.deepEqual(wrong, [])
})
