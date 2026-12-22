import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const MM_PER_METER = 1000
const PICTURE = 'data:image/png;base64,AA=='
// The feet of the notches lie on one line, and the outline starts in a notch.
const OUTLINE = [
    [32, 8],
    [28, 8],
    [28, 24],
    [24, 24],
    [24, 8],
    [20, 8],
    [20, 24],
    [16, 24],
    [16, 8],
    [12, 8],
    [12, 24],
    [8, 24],
    [8, 8],
    [0, 8],
    [0, 0],
    [40, 0],
    [40, 24],
    [32, 24]
]
const OUTLINE_AREA = 40 * 8 + 16 * (8 + 3 * 4)
const COPPER = OUTLINE.map(([x, y]) => [2 + x / 2, 1 + y / 4])
const COPPER_AREA = OUTLINE_AREA / 8

/**
 * Writes an invented KiCad board with notches and one copper area of the same
 * kind.
 * @returns {object} Document model.
 */
function madeBoard() {
    const copper = COPPER.map(([x, y]) => `(xy ${x} ${y})`).join(' ')
    const edges = OUTLINE.map(([x, y], index) => {
        const [nextX, nextY] = OUTLINE[(index + 1) % OUTLINE.length]
        return (
            ` (gr_line (start ${x} ${y}) (end ${nextX} ${nextY})` +
            ' (stroke (width 0.05) (type default)) (layer "Edge.Cuts"))'
        )
    }).join('')
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        edges +
        ' (zone (net 0) (net_name "") (layer "F.Cu") (hatch edge 0.5)' +
        ' (connect_pads (clearance 0.2)) (min_thickness 0.2) (fill yes)' +
        ` (polygon (pts ${copper}))` +
        ` (filled_polygon (layer "F.Cu") (pts ${copper})))` +
        ')'

    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Exports the board.
 * @param {string} format File format.
 * @param {object | null} [boardTextureRenderer] Draws the pictures of the board.
 * @returns {Promise<Uint8Array>}
 */
async function exportBoard(format, boardTextureRenderer = null) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer
    }).export({ format, documentModel: madeBoard() })
    return new Uint8Array(bytes)
}

/**
 * Measures the triangles that look up or down in every body of a file.
 * @param {object} scene Loaded scene.
 * @param {number} scale Millimeters per unit of the file.
 * @returns {Record<string, { up: number, down: number }>} Areas in square millimeters.
 */
function flatAreas(scene, scale) {
    const areas = {}
    scene.updateMatrixWorld(true)
    scene.traverse((part) => {
        if (!part.isMesh) return
        const geometry = part.geometry.index
            ? part.geometry.toNonIndexed()
            : part.geometry
        const { array } = geometry.attributes.position
        const name = (part.name || part.parent.name).split(/[-_]/u)[0]
        const area = (areas[name] ||= { up: 0, down: 0 })
        for (let index = 0; index < array.length; index += 9) {
            const [a, b, c] = [0, 3, 6].map((corner) =>
                new THREE.Vector3()
                    .fromArray(array, index + corner)
                    .applyMatrix4(part.matrixWorld)
                    .multiplyScalar(scale)
            )
            const { y } = b.sub(a).cross(c.sub(a))
            area[y > 0 ? 'up' : 'down'] += Math.abs(y) / 2
        }
    })
    return areas
}

/**
 * Asserts the areas of the board and of its copper.
 * @param {Record<string, { up: number, down: number }>} areas Measured areas.
 * @returns {void}
 */
function assertAreas(areas) {
    for (const [name, expected] of [
        ['board', OUTLINE_AREA],
        ['copper', COPPER_AREA]
    ]) {
        for (const side of ['up', 'down']) {
            const area = areas[name][side]
            assert.ok(
                Math.abs(area / expected - 1) < 0.001,
                `${name} ${side}: ${area} instead of ${expected}`
            )
        }
    }
}

test('exported WRL files hold the notches of boards and copper', async () => {
    const text = new TextDecoder().decode(await exportBoard('wrl'))

    assertAreas(flatAreas(new VRMLLoader().parse(text, ''), 1))
})

test('exported GLB files hold the notches of boards and copper', async () => {
    for (const renderer of [
        null,
        { render: async () => ({ top: '', bottom: '' }) }
    ]) {
        const bytes = await exportBoard('glb', renderer)
        const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '')

        assertAreas(flatAreas(scene, MM_PER_METER))
    }
})

test('exported STEP files hold boards with notches as solids', async () => {
    const text = new TextDecoder().decode(await exportBoard('step'))
    const faces = text.split('ADVANCED_FACE(').length - 1

    assert.match(text, /MANIFOLD_SOLID_BREP\('board'/u)
    assert.doesNotMatch(text, /TRIANGULATED_SURFACE_SET/u)
    // Two flat sides and one wall per edge, for the board and for the copper.
    assert.equal(faces, 2 * (OUTLINE.length + 2))
})

test('pictures of the board lie on both sides of a board with notches', async () => {
    const bytes = await exportBoard('gltf', {
        render: async () => ({ top: PICTURE, bottom: PICTURE + '=' })
    })
    const gltf = JSON.parse(new TextDecoder().decode(bytes))
    const board = gltf.meshes.find(({ name }) => name === 'board')
    const corners = board.primitives
        .filter(
            ({ material }) =>
                gltf.materials[material].pbrMetallicRoughness.baseColorTexture
        )
        .map(({ indices }) => gltf.accessors[indices].count)

    assert.deepEqual(corners, Array(2).fill((OUTLINE.length - 2) * 3))
})
