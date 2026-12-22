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
const GLTF_UNIT_MM = 1000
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
 * Describes the made-up body as glTF defines it: in meters, with `y` pointing
 * up.
 * @returns {{ json: object, binary: Buffer }} Description and its geometry.
 */
function gltfBody() {
    const points = corners(GLTF_UNIT_MM).map(([x, y, z]) => [x, z, -y])
    const positions = Float32Array.from(points.flat())
    const indices = Uint16Array.from(
        FACES.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])
    )
    const binary = Buffer.concat([
        Buffer.from(positions.buffer),
        Buffer.from(indices.buffer)
    ])
    const axes = [0, 1, 2].map((axis) => points.map((point) => point[axis]))

    return {
        json: {
            asset: { version: '2.0' },
            scene: 0,
            scenes: [{ nodes: [0] }],
            nodes: [{ mesh: 0 }],
            meshes: [
                { primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }
            ],
            accessors: [
                {
                    bufferView: 0,
                    componentType: 5126,
                    count: points.length,
                    type: 'VEC3',
                    min: axes.map((values) => Math.min(...values)),
                    max: axes.map((values) => Math.max(...values))
                },
                {
                    bufferView: 1,
                    componentType: 5123,
                    count: indices.length,
                    type: 'SCALAR'
                }
            ],
            bufferViews: [
                {
                    buffer: 0,
                    byteOffset: 0,
                    byteLength: positions.byteLength
                },
                {
                    buffer: 0,
                    byteOffset: positions.byteLength,
                    byteLength: indices.byteLength
                }
            ],
            buffers: [{ byteLength: binary.length }]
        },
        binary
    }
}

/**
 * Writes the made-up body as a GLTF file with its geometry inside.
 * @returns {string} File content.
 */
function gltfText() {
    const { json, binary } = gltfBody()
    json.buffers[0].uri =
        'data:application/octet-stream;base64,' + binary.toString('base64')

    return JSON.stringify(json)
}

/**
 * Writes the made-up body as a GLB file.
 * @returns {Uint8Array} File content.
 */
function glbBytes() {
    const { json, binary } = gltfBody()
    const text = JSON.stringify(json)
    const chunks = [
        ['JSON', Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4))],
        ['BIN\0', binary]
    ].flatMap(([type, content]) => {
        const head = Buffer.alloc(8)
        head.writeUInt32LE(content.length, 0)
        head.write(type, 4, 'latin1')
        return [head, content]
    })
    const head = Buffer.alloc(12)
    head.write('glTF', 0, 'latin1')
    head.writeUInt32LE(2, 4)
    head.writeUInt32LE(12 + Buffer.concat(chunks).length, 8)

    return Uint8Array.from(Buffer.concat([head, ...chunks]))
}

/**
 * Creates the made-up body as companion files of a board, each in the unit of
 * its format: VRML in tenths of an inch, as part libraries write it, OBJ in
 * millimeters, and glTF in meters.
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
        },
        {
            name: name + '.gltf',
            relativePath: name + '.gltf',
            format: 'gltf',
            payloadText: gltfText()
        },
        {
            name: name + '.glb',
            relativePath: name + '.glb',
            format: 'glb',
            bytes: glbBytes()
        }
    ]
}

/**
 * Encodes a KiCad board with one model on a part of its top side.
 * @param {string} modelName File name of the model.
 * @returns {ArrayBuffer} Board bytes.
 */
function createKicadBoard(modelName) {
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
        ` (model "\${KIPRJMOD}/${modelName}" (offset (xyz 0 0 0))` +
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

test('models of KiCad boards have their true size in every format', async () => {
    for (const asset of bodyAssets('body')) {
        const documentModel = EcadParserService.parseArrayBuffer(
            'neutral.kicad_pcb',
            createKicadBoard(asset.name)
        )
        const sessionAssets = [asset]

        assert.deepEqual(
            await exportedBodySize(documentModel, sessionAssets),
            BODY_MM,
            asset.name + ' in the exported board'
        )
        for (const scene of [
            EcadScene3dService.build(documentModel, { sessionAssets }),
            await EcadScene3dService.prepare(documentModel, { sessionAssets })
        ]) {
            assert.deepEqual(
                await shownBodySize(scene),
                BODY_MM,
                asset.name + ' in the 3D view'
            )
        }
    }
})

test('models beside Altium boards have their true size in every format', async () => {
    const documentModel = EcadParserService.parseArrayBuffer(
        'neutral.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BODY' }])
    )

    // All files show the same body, each in the unit of its format.
    for (const { name, relativePath, payloadText, bytes } of bodyAssets(
        'BODY'
    )) {
        const file = new File([bytes || payloadText], name)
        const scene = await EcadScene3dService.prepare(documentModel, {
            sessionAssets: [{ name, relativePath, file }]
        })

        assert.deepEqual(await shownBodySize(scene), BODY_MM, name)
    }
})
