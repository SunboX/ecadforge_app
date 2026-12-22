import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
    PcbAssemblyColor,
    PcbScene3dExternalModels
} from 'pcb-scene3d-viewer/scene3d'
import * as THREE from 'three'
import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadFormatRegistry } from '../../src/core/ecad/EcadFormatRegistry.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const RED = 'cc3319'
const BLUE = '2266ee'
const GRAY = new THREE.Color(...PcbAssemblyColor.DEFAULT).getHexString()
const CORNERS = [
    [-2, -1, 0],
    [2, -1, 0],
    [0, 2, 0],
    [0, 0, 3]
]

/**
 * Writes a made-up OBJ body in millimeters.
 * @param {string} library Name of its material file.
 * @returns {string} File text.
 */
function body(library) {
    return [
        'mtllib ' + library,
        ...CORNERS.map((corner) => 'v ' + corner.join(' ')),
        'usemtl body',
        'f 1 3 2',
        'f 1 2 4',
        'f 2 3 4',
        'f 3 1 4'
    ].join('\n')
}

/**
 * Writes a made-up material file.
 * @param {string} color Display color as hexadecimal digits.
 * @returns {string} File text.
 */
function material(color) {
    const channels = color
        .match(/../gu)
        .map((digits) => Number.parseInt(digits, 16) / 255)

    return `newmtl body\nKd ${channels.join(' ')}\n`
}

/** Three parts: two with material files of one name, one without its file. */
const MODEL_FILES = {
    'models/first/wide.obj': body('body.mtl'),
    'models/first/body.mtl': material(RED),
    'models/second/tall.obj': body('body.mtl'),
    'models/second/body.mtl': material(BLUE),
    'models/plain.obj': body('body.mtl')
}
const PART_MODELS = [
    'models/first/wide.obj',
    'models/second/tall.obj',
    'models/plain.obj'
]
const PART_COLORS = { U1: RED, U2: BLUE, U3: GRAY }

/**
 * Writes a KiCad board with one part for every model.
 * @returns {string} Board text.
 */
function kicadBoard() {
    const parts = PART_MODELS.map(
        (path, index) =>
            ` (footprint "Fixture:Body${index}" (layer "F.Cu")` +
            ` (at ${10 + index * 10} 10)` +
            ` (property "Reference" "U${index + 1}" (at 0 -4)` +
            ' (layer "F.SilkS"))' +
            ' (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))' +
            ` (model "\${KIPRJMOD}/${path}" (offset (xyz 0 0 0))` +
            ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))'
    )

    return (
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 40 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        parts.join('') +
        ')'
    )
}

/**
 * Writes a CircuitJSON board with one part for every model.
 * @returns {string} Board text.
 */
function circuitJsonBoard() {
    return JSON.stringify([
        {
            type: 'pcb_board',
            pcb_board_id: 'board',
            center: { x: 20, y: 10 },
            width: 40,
            height: 20,
            thickness: 1.6
        },
        ...PART_MODELS.flatMap((path, index) => {
            const ids = {
                source_component_id: 'source-' + index,
                pcb_component_id: 'pcb-' + index
            }
            const center = { x: 10 + index * 10, y: 10 }

            return [
                {
                    type: 'source_component',
                    source_component_id: ids.source_component_id,
                    name: 'U' + (index + 1),
                    ftype: 'simple_chip'
                },
                {
                    type: 'pcb_component',
                    ...ids,
                    center,
                    layer: 'top',
                    width: 4,
                    height: 3,
                    rotation: 0
                },
                {
                    type: 'cad_component',
                    cad_component_id: 'cad-' + index,
                    ...ids,
                    position: { ...center, z: 0.8 },
                    model_obj_url: path
                }
            ]
        })
    ])
}

/**
 * Encodes a text or passes bytes on.
 * @param {string | ArrayBuffer | Uint8Array} content File content.
 * @returns {ArrayBuffer}
 */
function buffer(content) {
    return typeof content === 'string'
        ? new TextEncoder().encode(content).buffer
        : new Uint8Array(content).buffer
}

/**
 * Opens files as the app does and returns the board with its session files.
 * @param {Record<string, string | ArrayBuffer | Uint8Array>} files Files by path.
 * @returns {Promise<{ documentModel: object, sessionAssets: object[] }>}
 */
async function open(files) {
    const { documents, assets } = await EcadParserService.parseEntries(
        Object.entries(files).map(([name, content]) => ({
            name,
            buffer: buffer(content)
        })),
        { worker: false }
    )

    assert.equal(documents.length, 1)
    return {
        documentModel: documents[0],
        sessionAssets: AppControllerParserData.mergeSessionAssets(
            [],
            assets.map((asset) =>
                AppControllerParserData.buildParsedAsset(asset)
            )
        )
    }
}

/**
 * Loads the models of a board as the 3D view does and lists their colors.
 * @param {{ documentModel: object, sessionAssets: object[] }} design Opened board.
 * @returns {Promise<Record<string, string>>} Display colors by designator.
 */
async function shownColors({ documentModel, sessionAssets }) {
    // A worker prepares the scene, so its result has to survive a copy.
    const sceneDescription = structuredClone(
        await EcadScene3dService.prepare(documentModel, { sessionAssets })
    )
    const externalModelsGroup = new THREE.Group()
    assert.deepEqual(
        await PcbScene3dExternalModels.loadIntoScene({
            three: THREE,
            sceneDescription,
            externalModelsGroup
        }),
        []
    )

    const colors = {}
    for (const group of externalModelsGroup.children) {
        group.traverse((node) => {
            if (!node.isMesh) return
            colors[group.userData.scene3dSelection.designator] = [node.material]
                .flat()[0]
                .color.getHexString()
        })
    }
    return colors
}

/**
 * Exports a board in one format.
 * @param {{ documentModel: object, sessionAssets: object[] }} design Opened board.
 * @param {string} format Export format.
 * @returns {Promise<{ bytes: Uint8Array, diagnostics: object[] }>}
 */
function exportBoard({ documentModel, sessionAssets }, format) {
    return new PcbAssemblyExportService({ boardTextureRenderer: null }).export({
        format,
        documentModel,
        sessionAssets,
        renderFallbackBodies: false
    })
}

/**
 * Lists the colors of the parts in an exported GLB file.
 * @param {Uint8Array} bytes File content.
 * @returns {Record<string, string>} Display colors by designator.
 */
function glbColors(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset)
    const gltf = JSON.parse(
        new TextDecoder().decode(
            bytes.subarray(20, 20 + view.getUint32(12, true))
        )
    )

    return Object.fromEntries(
        gltf.nodes.flatMap((node) => {
            const designator = /U\d/u.exec(node.name || '')?.[0]
            const primitive = gltf.meshes[node.mesh]?.primitives[0]
            if (!designator || !primitive) return []
            const [red, green, blue] =
                gltf.materials[primitive.material].pbrMetallicRoughness
                    .baseColorFactor
            return [
                [designator, new THREE.Color(red, green, blue).getHexString()]
            ]
        })
    )
}

/**
 * Turns the display color channels of a file into hexadecimal digits.
 * @param {string} channels Numbers from zero to one.
 * @returns {string}
 */
function digits(channels) {
    return channels
        .split(/[\s,]+/u)
        .map((value) =>
            Math.round(Number(value) * 255)
                .toString(16)
                .padStart(2, '0')
        )
        .join('')
}

const KICAD_FILES = { 'board.kicad_pcb': kicadBoard(), ...MODEL_FILES }

for (const [source, files] of [
    ['KiCad boards', KICAD_FILES],
    ['KiCad archives', { 'project.zip': FakeProjectArchives.zip(KICAD_FILES) }],
    ['CircuitJSON boards', { 'board.json': circuitJsonBoard(), ...MODEL_FILES }]
]) {
    test(`OBJ models of ${source} show the color of their material file`, async () => {
        const design = await open(files)
        assert.deepEqual(await shownColors(design), PART_COLORS)

        const glb = await exportBoard(design, 'glb')
        assert.deepEqual(glb.diagnostics, [])
        assert.deepEqual(glbColors(glb.bytes), PART_COLORS)

        const wrl = new TextDecoder().decode(
            (await exportBoard(design, 'wrl')).bytes
        )
        for (const [designator, color] of Object.entries(PART_COLORS)) {
            const shape = wrl
                .split('DEF ')
                .find((part) => part.startsWith('component_' + designator))
            assert.equal(
                digits(/diffuseColor ([\d. ]+)/u.exec(shape)[1].trim()),
                color
            )
        }

        const step = new TextDecoder().decode(
            (await exportBoard(design, 'step')).bytes
        )
        const stepColors = [
            ...step.matchAll(/COLOUR_RGB\(\s*'[^']*'\s*,\s*([^)]+)\)/gu)
        ].map((match) => digits(match[1].trim()))
        for (const color of Object.values(PART_COLORS)) {
            assert.ok(stepColors.includes(color), color)
        }
    })
}

test('OBJ models beside Altium boards show the color of their material file', async () => {
    const { documentModel } = await open({
        'board.PcbDoc': createNativePcbBuffer([
            { designator: 'U1', footprint: 'WIDE' }
        ])
    })
    // Files of a chosen folder stay files until a model is read.
    const sessionAssets = Object.entries({
        'project/models/wide.obj': body('colors/body.mtl'),
        'project/models/body.mtl': material(BLUE),
        'project/models/colors/body.mtl': material(RED)
    }).map(([path, content]) =>
        AppControllerParserData.buildCompanionAsset(
            Object.assign(new File([content], path.split('/').at(-1)), {
                webkitRelativePath: path
            })
        )
    )
    const design = { documentModel, sessionAssets }

    assert.deepEqual(await shownColors(design), { U1: RED })
    assert.equal(glbColors((await exportBoard(design, 'glb')).bytes).U1, RED)
})

test('chosen material files keep their folder in the session', () => {
    assert.deepEqual(
        AppControllerParserData.buildCompanionAsset({
            name: 'Body.MTL',
            webkitRelativePath: 'project/models/Body.MTL'
        }),
        {
            name: 'Body.MTL',
            relativePath: 'project/models/Body.MTL',
            file: {
                name: 'Body.MTL',
                webkitRelativePath: 'project/models/Body.MTL'
            },
            format: 'mtl'
        }
    )
})

test('the file dialog offers every kind of model file', async () => {
    const page = await readFile(
        new URL('../../src/index.html', import.meta.url),
        'utf8'
    )
    const offered = /id="fileInput"[\s\S]*?accept="([^"]+)"/u
        .exec(page)[1]
        .split(',')
        .filter((ending) => EcadFormatRegistry.isModelFile('body' + ending))

    assert.deepEqual(offered.sort(), [
        '.3mf',
        '.glb',
        '.gltf',
        '.mtl',
        '.obj',
        '.step',
        '.stl',
        '.stp',
        '.vrml',
        '.wrl'
    ])
})
