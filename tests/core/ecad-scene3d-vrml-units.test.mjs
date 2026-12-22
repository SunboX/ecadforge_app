import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbScene3dExternalModels } from 'pcb-scene3d-viewer/scene3d'
import * as THREE from 'three'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const BODY_MM = [11, 6, 2]
const VRML_UNIT_MM = 2.54
const MM_TO_MIL = 1000 / 25.4
const FACES = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7]
]

/**
 * Lists the corners of the made-up body, which stands on its origin.
 * @param {number} unitMm Millimeters of one model unit.
 * @returns {number[][]} Corners.
 */
function corners(unitMm) {
    const [x, y, z] = BODY_MM.map((size) => size / unitMm)

    return [0, z].flatMap((height) => [
        [-x / 2, -y / 2, height],
        [x / 2, -y / 2, height],
        [x / 2, y / 2, height],
        [-x / 2, y / 2, height]
    ])
}

/**
 * Creates the made-up body as companion files of a board: VRML in tenths of an
 * inch, as part libraries write it, and OBJ in millimeters.
 * @param {string} name File name without its ending.
 * @returns {object[]} Session assets.
 */
function bodyAssets(name) {
    const points = corners(VRML_UNIT_MM).map((point) => point.join(' '))
    const faces = FACES.map((face) => face.join(', ') + ', -1')

    return [
        {
            name: name + '.wrl',
            relativePath: name + '.wrl',
            format: 'wrl',
            payloadText:
                '#VRML V2.0 utf8\nShape { geometry IndexedFaceSet { coord' +
                ` Coordinate { point [ ${points.join(', ')} ] }` +
                ` coordIndex [ ${faces.join(', ')} ] } }\n`
        },
        {
            name: name + '.obj',
            relativePath: name + '.obj',
            format: 'obj',
            payloadText: [
                ...corners(1).map((point) => 'v ' + point.join(' ')),
                ...FACES.map(
                    (face) => 'f ' + face.map((index) => index + 1).join(' ')
                )
            ].join('\n')
        }
    ]
}

/**
 * Encodes a KiCad board with one model on a part of its top side.
 * @returns {ArrayBuffer} Board bytes.
 */
function createKicadBoard() {
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 30 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        ' (footprint "Fixture:Body" (layer "F.Cu") (at 15 10)' +
        ' (property "Reference" "U1" (at 0 -4) (layer "F.SilkS"))' +
        ' (pad "1" smd rect (at -4 0) (size 1 1) (layers "F.Cu"))' +
        ' (pad "2" smd rect (at 4 0) (size 1 1) (layers "F.Cu"))' +
        ' (model "${KIPRJMOD}/body.wrl" (offset (xyz 0 0 0))' +
        ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))))'

    return new TextEncoder().encode(source).buffer
}

/**
 * Exports a board as the app does and measures the body of its part.
 * @param {object} documentModel Document model.
 * @param {object[]} sessionAssets Companion model files.
 * @returns {Promise<number[]>} Width, depth, and height in millimeters.
 */
async function exportedBodySize(documentModel, sessionAssets) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'wrl',
        documentModel,
        sessionAssets,
        renderFallbackBodies: false
    })
    const part = new TextDecoder()
        .decode(bytes)
        .split('DEF ')
        .find((shape) => shape.startsWith('component_U1'))
    const points = part
        .match(/point \[([^\]]*)\]/u)[1]
        .split(',')
        .map((point) => point.trim().split(/\s+/u).map(Number))
        .filter((point) => point.length === 3)

    // The exported file has its height on the second axis.
    return [0, 2, 1].map((axis) => {
        const values = points.map((point) => point[axis])

        return Number((Math.max(...values) - Math.min(...values)).toFixed(3))
    })
}

/**
 * Loads the models of a scene as the 3D view does and measures them.
 * @param {object} sceneDescription Scene description.
 * @returns {Promise<number[]>} Width, depth, and height in millimeters.
 */
async function shownBodySize(sceneDescription) {
    const externalModelsGroup = new THREE.Group()
    await PcbScene3dExternalModels.loadIntoScene({
        three: THREE,
        sceneDescription,
        externalModelsGroup,
        modelLoaderOptions: { createVrmlLoader: () => new VRMLLoader() }
    })
    externalModelsGroup.updateMatrixWorld(true)

    return new THREE.Box3()
        .setFromObject(externalModelsGroup)
        .getSize(new THREE.Vector3())
        .toArray()
        .map((size) => Number((size / MM_TO_MIL).toFixed(3)))
}

test('VRML models of KiCad boards have their true size', async () => {
    const documentModel = EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        createKicadBoard()
    )
    const sessionAssets = bodyAssets('body')

    assert.deepEqual(
        await exportedBodySize(documentModel, sessionAssets),
        BODY_MM
    )
    for (const scene of [
        EcadScene3dService.build(documentModel, { sessionAssets }),
        await EcadScene3dService.prepare(documentModel, { sessionAssets })
    ]) {
        assert.deepEqual(await shownBodySize(scene), BODY_MM)
    }
})

test('VRML models beside Altium boards have their true size', async () => {
    const documentModel = EcadParserService.parseArrayBuffer(
        'neutral.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BODY' }])
    )

    // Both files show the same body, each in the unit of its format.
    for (const { name, relativePath, payloadText } of bodyAssets('BODY')) {
        const file = new File([payloadText], name)
        const scene = await EcadScene3dService.prepare(documentModel, {
            sessionAssets: [{ name, relativePath, file }]
        })

        assert.deepEqual(await shownBodySize(scene), BODY_MM, name)
    }
})
