import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import {
    PcbScene3dExternalModels,
    PcbScene3dViewScale
} from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const PRESETS = ['top', 'isometric', 'bottom']

// An angle in tenths of an inch: 10 mm to the right and 3 mm up from its corner.
const ANGLE = {
    name: 'angle.wrl',
    relativePath: 'angle.wrl',
    format: 'wrl',
    payloadText: `#VRML V2.0 utf8
Transform { scale 0.3937008 0.3937008 0.3937008 children [
  Shape { geometry IndexedFaceSet {
    coord Coordinate { point [ 0 0 0, 10 0 0, 0 3 0, 0 0 1 ] }
    coordIndex [ 0,2,1,-1, 0,1,3,-1, 0,3,2,-1, 1,2,3,-1 ]
  } }
] }
`
}

/**
 * Writes a part with the angle and a pad below each of its three ends.
 * @param {string} reference Reference.
 * @param {string} place Place and turn on the board.
 * @param {'F' | 'B'} side Side of the board.
 * @returns {string}
 */
function part(reference, place, side) {
    // KiCad writes the parts of the bottom as they are seen from the top.
    const up = side === 'F' ? -3 : 3
    const pads = [
        [0, 0],
        [10, 0],
        [0, up]
    ].map(
        ([x, y], index) =>
            `(pad "${index + 1}" smd rect (at ${x} ${y}) (size 1 1) (layers "${side}.Cu"))`
    )
    return `(footprint "Made:Angle" (layer "${side}.Cu") (at ${place})
        (property "Reference" "${reference}" (at 0 5) (layer "${side}.SilkS"))
        ${pads.join(' ')}
        (model "\${KIPRJMOD}/angle.wrl" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`
}

/**
 * Finds the ends of the model that belong to its pads.
 * @param {object} group Models of the scene.
 * @param {{ x: number, y: number }[]} pads Pads of the board in mils.
 * @returns {number[]} Distance of each pad to the closest corner of a model in tenths of a millimeter.
 */
function distancesToPads(group, pads) {
    const corners = []
    group.updateMatrixWorld(true)
    group.traverse((node) => {
        const position = node.geometry?.attributes?.position
        for (let index = 0; index < (position?.count || 0); index += 1) {
            corners.push(
                new THREE.Vector3()
                    .fromBufferAttribute(position, index)
                    .applyMatrix4(node.matrixWorld)
            )
        }
    })
    return pads.map(({ x, y }) =>
        Math.round(
            Math.min(
                ...corners.map((corner) =>
                    Math.hypot(corner.x - x, corner.y - y)
                )
            ) *
                MM_PER_MIL *
                10
        )
    )
}

test('Models of a KiCad board stand on their pads in every 3D view', async () => {
    const [{ documentModel }] = await FakeViewerPage.open({
        'made.kicad_pcb': FakePartDocuments.board([
            part('T1', '50 60', 'F'),
            part('T2', '80 60 90', 'F'),
            part('B1', '50 100', 'B'),
            part('B2', '80 100 90', 'B')
        ])
    })
    const scene = EcadScene3dService.build(documentModel, {
        sessionAssets: [ANGLE],
        modelRegistry: EcadScene3dService.createModelRegistry(documentModel, [
            ANGLE
        ])
    })
    const { centerX = 0, centerY = 0 } = scene.board
    const pads = scene.detail.pads.map(({ x, y }) => ({
        x: x - centerX,
        y: y - centerY
    }))
    assert.equal(scene.externalPlacements.length, 4)
    assert.equal(pads.length, 12)

    for (const opened of PRESETS) {
        const group = new THREE.Group()
        const diagnostics = await PcbScene3dExternalModels.loadIntoScene({
            three: THREE,
            sceneDescription: scene,
            externalModelsGroup: group,
            modelLoaderOptions: { createVrmlLoader: () => new VRMLLoader() },
            modelViewScale: PcbScene3dViewScale.resolve(opened, scene)
        })
        assert.deepEqual(diagnostics, [])

        for (const shown of [opened, ...PRESETS]) {
            PcbScene3dExternalModels.applyViewCompensation(
                group,
                PcbScene3dViewScale.resolve(shown, scene)
            )
            assert.deepEqual(
                distancesToPads(group, pads),
                pads.map(() => 0),
                `opened in ${opened}, shown in ${shown}`
            )
        }
    }
})
