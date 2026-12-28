import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import { PcbScene3dExternalModels } from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const PITCH = 2.54
const PLACES = [0, 1, 2, 3].map((index) => index * PITCH)
const PALE_GOLD = [0.859, 0.738, 0.496]
const SILVER = [0.824, 0.82, 0.781]
const BLACK = [0.15, 0.148, 0.145]

/**
 * Writes boxes of one color as a single shape, as KiCad does with the pins of a header.
 * @param {number[]} color Red, green, and blue.
 * @param {number[][]} boxes Lowest and highest x, y, and z of each box in millimeters.
 * @returns {string}
 */
function shape(color, boxes) {
    const points = boxes.flatMap(([x0, x1, y0, y1, z0, z1]) =>
        [z0, z1].flatMap((z) => [
            `${x0} ${y0} ${z}`,
            `${x1} ${y0} ${z}`,
            `${x1} ${y1} ${z}`,
            `${x0} ${y1} ${z}`
        ])
    )
    const faces = boxes.flatMap((_, box) =>
        [
            [3, 2, 1, 0],
            [4, 5, 6, 7],
            [0, 1, 5, 4],
            [1, 2, 6, 5],
            [2, 3, 7, 6],
            [3, 0, 4, 7]
        ].map((face) => `${face.map((corner) => box * 8 + corner)},-1`)
    )
    return `Shape {
        appearance Appearance { material Material { diffuseColor ${color.join(' ')} } }
        geometry IndexedFaceSet {
            coord Coordinate { point [ ${points.join(', ')} ] }
            coordIndex [ ${faces.join(', ')} ]
        }
    }`
}

/**
 * Writes the model of a header.
 * @param {number[][]} spans Lowest and highest z of each part of its pins in millimeters.
 * @param {number[]} color Color of its pins.
 * @returns {{ name: string, relativePath: string, format: string, payloadText: string }}
 */
function model(spans, color) {
    const pins = spans.map(([low, high]) =>
        shape(
            color,
            PLACES.map((x) => [x - 0.32, x + 0.32, -0.32, 0.32, low, high])
        )
    )
    return {
        name: 'header.wrl',
        relativePath: 'header.wrl',
        format: 'wrl',
        payloadText: `#VRML V2.0 utf8
Transform { scale 0.3937008 0.3937008 0.3937008 children [
${pins.join('\n')}
${shape(BLACK, [[-1.27, 3.5 * PITCH, -1.27, 1.27, 0, 2.54]])}
] }
`
    }
}

/**
 * Writes a header whose model has all its pins in one shape.
 * @param {string} reference Reference.
 * @param {number} y Place on the board.
 * @param {string} kind Kind of its holes in KiCad.
 * @returns {string}
 */
function header(reference, y, kind) {
    const pads = PLACES.map(
        (x, index) =>
            `(pad "${index + 1}" ${kind} circle (at ${x} 0) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))`
    )
    return `(footprint "Made:Header" (layer "F.Cu") (at 50 ${y})
        (property "Reference" "${reference}" (at 0 5) (layer "F.SilkS"))
        ${pads.join(' ')}
        (model "\${KIPRJMOD}/header.wrl" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`
}

/**
 * Loads a board with one header and reads the finish of its parts.
 * @param {string} kind Kind of its holes in KiCad.
 * @param {number[][]} [spans] Lowest and highest z of each part of its pins in millimeters.
 * @param {number[]} [color] Color of its pins.
 * @returns {Promise<Record<'pins' | 'body', number> & { finishes: Set<string> }>} How metallic the least metallic pin and the body are, and the different finishes of the pins.
 */
async function finishes(kind, spans = [[-3, 8.5]], color = PALE_GOLD) {
    const asset = model(spans, color)
    const tone = new THREE.Color(...color)
    const linear = tone.clone().convertSRGBToLinear()
    const [{ documentModel }] = await FakeViewerPage.open({
        'made.kicad_pcb': FakePartDocuments.board([header('J1', 60, kind)])
    })
    const group = new THREE.Group()
    const diagnostics = await PcbScene3dExternalModels.loadIntoScene({
        three: THREE,
        sceneDescription: EcadScene3dService.build(documentModel, {
            sessionAssets: [asset],
            modelRegistry: EcadScene3dService.createModelRegistry(
                documentModel,
                [asset]
            )
        }),
        externalModelsGroup: group,
        modelLoaderOptions: { createVrmlLoader: () => new VRMLLoader() }
    })
    assert.deepEqual(diagnostics, [])
    const found = { finishes: new Set() }
    group.traverse(({ material }) => {
        if (!material?.color) return
        const { r, g, b } = material.color
        const isPin = [tone, linear].some(
            (pin) => Math.hypot(pin.r - r, pin.g - g, pin.b - b) < 0.01
        )
        if (isPin) {
            found.pins = Math.min(found.pins ?? 1, material.metalness ?? 0)
            found.finishes.add(`${material.roughness} ${material.metalness}`)
        } else if (r < 0.1) found.body = material.metalness ?? 0
    })
    return found
}

test('Pins of a header in one shape are metal in plated holes, its body is not', async () => {
    const { pins, body } = await finishes('thru_hole')
    assert.ok(pins > 0.7, `pins ${pins}`)
    assert.equal(body, 0)
})

test('Pegs in one shape stay plastic in holes without copper', async () => {
    const { pins } = await finishes('np_thru_hole')
    assert.equal(pins, 0)
})

test('Pins in several parts are metal over their whole length', async () => {
    const parts = [
        [-3, 0.5],
        [0.5, 8.5]
    ]
    const { pins, body } = await finishes('thru_hole', parts)
    assert.ok(pins > 0.7, `pins ${pins}`)
    assert.equal(body, 0)
    assert.equal((await finishes('np_thru_hole', parts)).pins, 0)
})

test('Silver pins in several parts have one finish over their whole length', async () => {
    const parts = [
        [-3, 0.5],
        [0.5, 8.5]
    ]
    const {
        pins,
        body,
        finishes: all
    } = await finishes('thru_hole', parts, SILVER)
    assert.ok(pins > 0.7, `pins ${pins}`)
    assert.equal(body, 0)
    assert.equal(all.size, 1, [...all].join(', '))
})
