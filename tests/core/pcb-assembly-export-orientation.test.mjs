import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const MM_PER_METER = 1000
const ENCODER = new TextEncoder()

// A wedge of 6 by 2 by 4 mm in tenths of an inch, with its right angle on the origin.
const WEDGE = {
    name: 'wedge.wrl',
    relativePath: 'wedge.wrl',
    format: 'wrl',
    payloadText: `#VRML V2.0 utf8
Transform { scale 0.3937008 0.3937008 0.3937008 children [
  Shape { geometry IndexedFaceSet {
    coord Coordinate { point [ 0 0 0, 6 0 0, 0 2 0, 0 0 4 ] }
    coordIndex [ 0,2,1,-1, 0,1,3,-1, 0,3,2,-1, 1,2,3,-1 ]
  } }
] }
`
}

/**
 * Writes the same wedge as a 3MF file in inches.
 * @returns {object} Companion model file.
 */
function threeMfWedge() {
    const vertices = [
        [0, 0, 0],
        [6, 0, 0],
        [0, 2, 0],
        [0, 0, 4]
    ].map((point) => {
        const [x, y, z] = point.map((value) => value / 25.4)
        return `<vertex x="${x}" y="${y}" z="${z}"/>`
    })
    const model =
        '<model unit="inch" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">' +
        `<resources><object id="1"><mesh><vertices>${vertices.join('')}</vertices><triangles>` +
        '<triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="1" v3="3"/>' +
        '<triangle v1="0" v2="3" v3="2"/><triangle v1="1" v2="2" v3="3"/>' +
        '</triangles></mesh></object></resources><build><item objectid="1"/></build></model>'

    return {
        name: 'wedge.3mf',
        relativePath: 'wedge.3mf',
        format: '3mf',
        payloadBytes: zipSync({ '3D/3dmodel.model': strToU8(model) })
    }
}

/**
 * Exports a board as GLB and reads it with the loader of Three.js.
 * @param {object} documentModel Document model.
 * @param {object[]} sessionAssets Companion model files.
 * @returns {Promise<object>} Scene.
 */
async function exportedScene(documentModel, sessionAssets) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({ format: 'glb', documentModel, sessionAssets })
    const { scene } = await new GLTFLoader().parseAsync(
        new Uint8Array(bytes).buffer,
        ''
    )

    return scene
}

/**
 * Exports a board as GLB and measures its parts as another program sees them.
 * @param {object} documentModel Document model.
 * @param {object[]} [sessionAssets] Companion model files.
 * @returns {Promise<Map<string, { min: number[], max: number[] }>>} Boxes in millimeters by name, with the top side up and `y` to the north.
 */
async function exportedBoxes(documentModel, sessionAssets = []) {
    const scene = await exportedScene(documentModel, sessionAssets)
    scene.updateMatrixWorld(true)
    const boxes = new Map()
    scene.traverse((part) => {
        if (!part.name || part === scene) return
        const { min, max } = new THREE.Box3().setFromObject(part, true)
        // glTF has its height on y and the south of the board on z.
        const round = (values) =>
            values.map((value) => Math.round(value * MM_PER_METER * 10) / 10)
        boxes.set(part.name, {
            min: round([min.x, -max.z, min.y]),
            max: round([max.x, -min.z, max.y])
        })
    })
    return boxes
}

/**
 * Finds the box of the first part whose name begins with a text.
 * @param {Map<string, { min: number[], max: number[] }>} boxes Boxes by name.
 * @param {string} start Begin of the name.
 * @returns {{ min: number[], max: number[] }} Box.
 */
function boxOf(boxes, start) {
    const name = [...boxes.keys()].find((key) => key.startsWith(start))
    assert.ok(name, start + ' in ' + [...boxes.keys()].join(', '))
    return boxes.get(name)
}

test('exported KiCad boards show their parts where the board has them', async () => {
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 40 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        ' (footprint "Fixture:Wedge" (layer "F.Cu") (at 10 5 90)' +
        ' (property "Reference" "U1" (at 0 -4) (layer "F.SilkS"))' +
        ' (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))' +
        ' (model "${KIPRJMOD}/wedge.wrl" (offset (xyz 0 0 0))' +
        ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))))'
    const boxes = await exportedBoxes(
        EcadParserService.parseArrayBuffer(
            'neutral.kicad_pcb',
            ENCODER.encode(source).buffer
        ),
        [WEDGE]
    )
    const board = boxOf(boxes, 'board')
    const part = boxOf(boxes, 'component-U1')

    // The part lies 10 mm east and 5 mm south of the north-west corner. A
    // quarter turn to the left lets its long edge point to the north.
    assert.deepEqual([board.min[0], board.max[1]], [-20, 10])
    assert.deepEqual([part.min[0], part.max[0]], [-12, -10])
    assert.deepEqual([part.min[1], part.max[1]], [5, 11])
    assert.equal(Math.round((part.max[2] - part.min[2]) * 10) / 10, 4)
})

test('exported boards hold 3MF models where they hold WRL models', async () => {
    const boxes = []

    for (const asset of [WEDGE, threeMfWedge()]) {
        const documentModel = EcadParserService.parseArrayBuffer(
            'made.kicad_pcb',
            ENCODER.encode(
                '(kicad_pcb (version 20240108) (general (thickness 1.6))' +
                    ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))' +
                    ' (gr_rect (start 100 50) (end 140 75) (layer "Edge.Cuts"))' +
                    ' (footprint "Made:U1" (layer "F.Cu") (at 110 60 90)' +
                    ' (property "Reference" "U1" (at 0 0) (layer "F.SilkS"))' +
                    ` (model "\${KIPRJMOD}/${asset.name}" (offset (xyz 0 0 0))` +
                    ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))))'
            ).buffer
        )
        boxes.push(
            boxOf(await exportedBoxes(documentModel, [asset]), 'component-U1')
        )
    }
    const [wrl, threeMf] = boxes

    assert.deepEqual(threeMf, wrl)
    assert.deepEqual(
        threeMf.max.map((value, axis) =>
            Math.round((value - threeMf.min[axis]) * 10)
        ),
        [20, 60, 40]
    )
})

test('exported boards show models in the colors of their files', async () => {
    const corners = ['0 0 0', '6 0 0', '0 2 0', '0 0 4']
    const [red, green, blue] = [0x22, 0x66, 0xee].map((value) => value / 255)
    const assets = [
        {
            ...WEDGE,
            payloadText: WEDGE.payloadText.replace(
                'Shape {',
                `Shape { appearance Appearance { material Material { diffuseColor ${red} ${green} ${blue} } }`
            )
        },
        {
            name: 'wedge.obj',
            relativePath: 'wedge.obj',
            format: 'obj',
            payloadText: [
                ...corners.map((point) => `v ${point} ${red} ${green} ${blue}`),
                'f 1 3 2',
                'f 1 2 4',
                'f 1 4 3',
                'f 2 3 4'
            ].join('\n')
        }
    ]
    const footprints = assets.map(
        ({ name }, index) =>
            ` (footprint "Made:U${index + 1}" (layer "F.Cu") (at ${110 + index * 15} 60)` +
            ` (property "Reference" "U${index + 1}" (at 0 0) (layer "F.SilkS"))` +
            ` (model "\${KIPRJMOD}/${name}" (offset (xyz 0 0 0))` +
            ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))'
    )
    const scene = await exportedScene(
        EcadParserService.parseArrayBuffer(
            'made.kicad_pcb',
            ENCODER.encode(
                '(kicad_pcb (version 20240108) (general (thickness 1.6))' +
                    ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))' +
                    ' (gr_rect (start 100 50) (end 140 75) (layer "Edge.Cuts"))' +
                    footprints.join('') +
                    ')'
            ).buffer
        ),
        assets
    )

    for (const designator of ['U1', 'U2']) {
        const { geometry, material } = scene.getObjectByName(
            'component-' + designator
        )
        const color = material.color.clone()
        if (geometry.hasAttribute('color')) {
            color.multiply(
                new THREE.Color().fromBufferAttribute(
                    geometry.getAttribute('color'),
                    0
                )
            )
        }
        assert.equal(color.getHexString(), '2266ee', designator)
    }
})

test('exported boards show the pictures of 3MF models', async () => {
    // The first bytes of a PNG file are enough, the export copies them.
    const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const model =
        '<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"' +
        ' xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"><resources>' +
        '<m:texture2d id="1" path="/3D/Textures/mark.png" contenttype="image/png"/>' +
        '<m:texture2dgroup id="2" texid="1"><m:tex2coord u="0" v="0"/>' +
        '<m:tex2coord u="1" v="0"/><m:tex2coord u="0" v="1"/></m:texture2dgroup>' +
        '<object id="3"><mesh><vertices><vertex x="0" y="0" z="3"/>' +
        '<vertex x="6" y="0" z="3"/><vertex x="0" y="2" z="3"/></vertices><triangles>' +
        '<triangle v1="0" v2="1" v3="2" pid="2" p1="0" p2="1" p3="2"/>' +
        '</triangles></mesh></object></resources><build><item objectid="3"/></build></model>'
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'gltf',
        documentModel: EcadParserService.parseArrayBuffer(
            'made.kicad_pcb',
            ENCODER.encode(
                '(kicad_pcb (version 20240108) (general (thickness 1.6))' +
                    ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))' +
                    ' (gr_rect (start 100 50) (end 140 75) (layer "Edge.Cuts"))' +
                    ' (footprint "Made:U1" (layer "F.Cu") (at 110 60)' +
                    ' (property "Reference" "U1" (at 0 0) (layer "F.SilkS"))' +
                    ' (model "${KIPRJMOD}/sign.3mf" (offset (xyz 0 0 0))' +
                    ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))))'
            ).buffer
        ),
        sessionAssets: [
            {
                name: 'sign.3mf',
                relativePath: 'sign.3mf',
                format: '3mf',
                payloadBytes: zipSync({
                    '3D/3dmodel.model': strToU8(model),
                    '3D/Textures/mark.png': picture
                })
            }
        ]
    })
    const gltf = JSON.parse(new TextDecoder().decode(bytes))
    const buffer = Buffer.from(gltf.buffers[0].uri.split(',')[1], 'base64')
    const [primitive] = gltf.meshes.find(({ name }) =>
        name.startsWith('component-U1')
    ).primitives
    const read = (name, size) => {
        const accessor = gltf.accessors[primitive.attributes[name]]
        const { byteOffset } = gltf.bufferViews[accessor.bufferView]
        return Array.from({ length: accessor.count }, (_, row) =>
            Array.from({ length: size }, (_, column) =>
                buffer.readFloatLE(byteOffset + (row * size + column) * 4)
            )
        )
    }
    const positions = read('POSITION', 3)
    const west = Math.min(...positions.map(([x]) => x))
    const south = Math.max(...positions.map(([, , z]) => z))

    assert.equal(gltf.images.length, 1)
    assert.deepEqual(
        Buffer.from(gltf.images[0].uri.split(',')[1], 'base64'),
        Buffer.from(picture)
    )
    assert.ok(
        gltf.materials[primitive.material].pbrMetallicRoughness.baseColorTexture
    )
    // The picture has its left edge in the west and its lower edge in the south.
    assert.deepEqual(
        read('TEXCOORD_0', 2),
        positions.map(([x, , z]) => [
            x - west > 0.001 ? 1 : 0,
            south - z > 0.001 ? 0 : 1
        ])
    )
})

test('exported Altium boards hold the models that lie beside them', async () => {
    const name = 'WEDGE.wrl'
    const boxes = await exportedBoxes(
        EcadParserService.parseArrayBuffer(
            'neutral.PcbDoc',
            createNativePcbBuffer([{ designator: 'U1', footprint: 'WEDGE' }])
        ),
        [
            {
                name,
                relativePath: name,
                file: new File([WEDGE.payloadText], name)
            }
        ]
    )
    const part = boxOf(boxes, 'component-U1')
    const size = part.max.map(
        (value, axis) => Math.round((value - part.min[axis]) * 10) / 10
    )

    assert.deepEqual(size, [6, 2, 4])
    assert.ok(part.min[2] >= boxOf(boxes, 'board').max[2])
})

test('exported Gerber boards show their copper where the files have it', async () => {
    const head = ['%FSLAX24Y24*%', '%MOMM*%']
    const { documents, documentModel } = await EcadParserService.parseEntries([
        {
            name: 'neutral.GKO',
            buffer: ENCODER.encode(
                [
                    ...head,
                    '%ADD10C,0.1*%',
                    'D10*',
                    'X0Y0D02*',
                    'X400000Y0D01*',
                    'X400000Y200000D01*',
                    'X0Y200000D01*',
                    'X0Y0D01*',
                    'M02*'
                ].join('\n')
            ).buffer
        },
        {
            name: 'neutral.GTL',
            buffer: ENCODER.encode(
                [
                    ...head,
                    '%ADD11R,2X1*%',
                    'D11*',
                    'X50000Y150000D03*',
                    'M02*'
                ].join('\n')
            ).buffer
        }
    ])
    const [first] = documents || [documentModel]
    const pad = boxOf(
        await exportedBoxes(first.documentModel || first.document || first),
        'pad-top'
    )

    // Gerber files count y up: the pad lies 5 mm above the middle.
    assert.deepEqual(pad.min.slice(0, 2), [-16, 4.5])
    assert.deepEqual(pad.max.slice(0, 2), [-14, 5.5])
})

test('exported CircuitJSON boards of other programs count y up', async () => {
    const boxes = await exportedBoxes(
        EcadParserService.parseArrayBuffer(
            'neutral.circuit.json',
            ENCODER.encode(
                JSON.stringify([
                    {
                        type: 'pcb_board',
                        pcb_board_id: 'board_1',
                        center: { x: 0, y: 0 },
                        width: 40,
                        height: 20,
                        thickness: 1.6
                    },
                    {
                        type: 'pcb_smtpad',
                        pcb_smtpad_id: 'pad_1',
                        shape: 'rect',
                        x: -15,
                        y: 5,
                        width: 2,
                        height: 1,
                        layer: 'top'
                    }
                ])
            ).buffer
        )
    )
    const pad = boxOf(boxes, 'pad-top')

    assert.deepEqual(pad.min.slice(0, 2), [-16, 4.5])
    assert.deepEqual(pad.max.slice(0, 2), [-14, 5.5])
})

test('exported CircuitJSON boards turn models around all axes on both sides', async () => {
    const parts = [
        // Drawn with y up, the wedge has to be tilted to stand on the board.
        ['top', { x: 90, y: 0, z: 0 }, [0, -4, 0], [6, 0, 2]],
        ['top', { x: 0, y: 0, z: 90 }, [-2, 0, 0], [0, 6, 4]],
        // The bottom as tscircuit writes it: turned over, then the other way.
        ['bottom', { x: 0, y: 180, z: 0 }, [-6, 0, -4], [0, 2, 0]],
        ['bottom', { x: 0, y: 180, z: -90 }, [-2, -6, -4], [0, 0, 0]]
    ]

    for (const [layer, rotation, min, max] of parts) {
        const position = { x: 5, y: 3, z: layer === 'top' ? 0.8 : -0.8 }
        const boxes = await exportedBoxes(
            EcadParserService.parseArrayBuffer(
                'neutral.circuit.json',
                ENCODER.encode(
                    JSON.stringify([
                        {
                            type: 'pcb_board',
                            pcb_board_id: 'board_1',
                            center: { x: 0, y: 0 },
                            width: 40,
                            height: 20,
                            thickness: 1.6
                        },
                        {
                            type: 'source_component',
                            source_component_id: 'source_1',
                            name: 'U1',
                            ftype: 'simple_chip'
                        },
                        {
                            type: 'pcb_component',
                            pcb_component_id: 'part_1',
                            source_component_id: 'source_1',
                            center: { x: 5, y: 3 },
                            width: 6,
                            height: 2,
                            rotation: Math.abs(rotation.z),
                            layer
                        },
                        {
                            type: 'cad_component',
                            cad_component_id: 'model_1',
                            pcb_component_id: 'part_1',
                            source_component_id: 'source_1',
                            position,
                            rotation,
                            model_wrl_url: WEDGE.name,
                            model_unit_to_mm_scale_factor: 2.54
                        }
                    ])
                ).buffer
            ),
            [WEDGE]
        )
        const part = boxOf(boxes, 'component-U1')
        const local = (corner) =>
            corner.map((value, axis) => {
                const origin = [position.x, position.y, position.z][axis]
                return Math.round((value - origin) * 10) / 10 || 0
            })

        assert.deepEqual(
            [local(part.min), local(part.max)],
            [min, max],
            layer + JSON.stringify(rotation)
        )
    }
})
