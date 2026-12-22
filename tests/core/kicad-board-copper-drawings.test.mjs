import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import createCadKernel from '@sunbox/occt-import-js'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

// The GLTF loader reports its progress with an event that Node.js does not have.
globalThis.ProgressEvent ??= class extends Event {}

const MM_PER_METER = 1000
const CELL = 10
const WIDTH = 0.4

/**
 * Shapes of the board, each with the box of its center line in its cell and with whether
 * copper covers the middle of the box.
 */
const SHAPES = [
    ['line', '(start 2 2) (end 8 6)', 'no', [2, 2, 8, 6], true],
    ['arc', '(start 2 5) (mid 5 2) (end 8 5)', 'no', [2, 2, 8, 5], false],
    [
        'curve',
        '(pts (xy 2 2) (xy 2 6) (xy 8 2) (xy 8 6))',
        'no',
        [2, 2, 8, 6],
        true
    ],
    ['rect', '(start 2 2) (end 8 6)', 'no', [2, 2, 8, 6], false],
    ['rect', '(start 2 2) (end 8 6)', 'yes', [2, 2, 8, 6], true],
    ['circle', '(center 5 5) (end 8 5)', 'no', [2, 2, 8, 8], false],
    ['circle', '(center 5 5) (end 8 5)', 'yes', [2, 2, 8, 8], true],
    ['poly', '(pts (xy 2 2) (xy 8 2) (xy 8 6))', 'no', [2, 2, 8, 6], true],
    ['poly', '(pts (xy 2 2) (xy 8 2) (xy 8 7))', 'yes', [2, 2, 8, 7], true]
]

/**
 * Moves the points of a shape.
 * @param {string} points Points as KiCad writes them.
 * @param {number} dx Way to the right.
 * @param {number} dy Way down.
 * @returns {string}
 */
function moved(points, dx, dy) {
    return points.replace(
        /\((start|mid|end|center|xy) (\S+) ([^)]+)\)/gu,
        (_, name, x, y) => `(${name} ${Number(x) + dx} ${Number(y) + dy})`
    )
}

/**
 * Opens an invented KiCad board that draws every shape on both faces and on one inner
 * layer. The board draws the first row of a face, parts draw the second one.
 * @returns {object} Document model.
 */
function madeBoard() {
    const drawing = (prefix, [type, points, fill], layer, dx, dy) =>
        ` (${prefix}_${type} ${moved(points, dx, dy)}` +
        ` (stroke (width ${WIDTH}) (type solid)) (fill ${fill})` +
        ` (layer "${layer}"))`
    const rows = ['F.Cu', 'B.Cu', 'In1.Cu'].flatMap((layer, row) =>
        SHAPES.map((shape, column) =>
            drawing('gr', shape, layer, column * CELL, row * CELL)
        )
    )
    const parts = ['F.Cu', 'B.Cu'].flatMap((layer, row) =>
        SHAPES.map(
            (shape, column) =>
                ` (footprint "Made:Shape" (layer "${layer}")` +
                ` (at ${column * CELL} ${(row + 3) * CELL})` +
                ` (property "Reference" "U${row}${column}" (at 0 0)` +
                ` (layer "${layer[0]}.SilkS") (hide yes))` +
                drawing('fp', shape, layer, 0, 0) +
                ')'
        )
    )
    const source =
        '(kicad_pcb (version 20241229) (generator "pcbnew")' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (4 "In1.Cu" signal) (6 "In2.Cu" signal)' +
        ' (2 "B.Cu" signal) (25 "Edge.Cuts" user))' +
        ` (gr_rect (start 0 0) (end ${SHAPES.length * CELL} ${5 * CELL})` +
        ' (stroke (width 0.05) (type solid)) (fill no) (layer "Edge.Cuts"))' +
        rows.join('') +
        parts.join('') +
        ')'

    return EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Lists the triangles of a loaded scene.
 * @param {object} scene Loaded scene.
 * @param {number} scale Millimeters per unit of the file.
 * @returns {number[][][]} Triangles in millimeters with the height on `y`.
 */
function sceneTriangles(scene, scale) {
    const triangles = []
    scene.updateMatrixWorld(true)
    scene.traverse((part) => {
        if (!part.isMesh) return
        const { attributes } = part.geometry.index
            ? part.geometry.toNonIndexed()
            : part.geometry
        for (let index = 0; index < attributes.position.count; index += 3) {
            triangles.push(
                [0, 1, 2].map((corner) =>
                    new THREE.Vector3()
                        .fromBufferAttribute(
                            attributes.position,
                            index + corner
                        )
                        .applyMatrix4(part.matrixWorld)
                        .multiplyScalar(scale)
                        .toArray()
                )
            )
        }
    })
    return triangles
}

/**
 * Lists the triangles of a STEP file as the CAD kernel of the 3D view reads them.
 * @param {Uint8Array} bytes File.
 * @returns {Promise<number[][][]>} Triangles in millimeters with the height on `y`.
 */
async function stepTriangles(bytes) {
    const kernel = await createCadKernel({
        wasmBinary: await readFile(
            new URL(
                './occt-import-js.wasm',
                import.meta.resolve('@sunbox/occt-import-js')
            )
        ),
        // Keeps the kernel from fetching the file that it already has.
        locateFile: () => 'data:application/octet-stream;base64,'
    })
    return kernel.ReadFile('step', bytes, null).meshes.flatMap((mesh) => {
        const { array } = mesh.attributes.position
        const corners = Array.from(mesh.index.array, (corner) =>
            array.slice(corner * 3, corner * 3 + 3)
        )
        return Array.from({ length: corners.length / 3 }, (_, index) =>
            corners.slice(index * 3, index * 3 + 3)
        )
    })
}

const READERS = {
    glb: async (bytes) =>
        sceneTriangles(
            (await new GLTFLoader().parseAsync(bytes.buffer, '')).scene,
            MM_PER_METER
        ),
    gltf: async (bytes) =>
        sceneTriangles(
            (
                await new GLTFLoader().parseAsync(
                    new TextDecoder().decode(bytes),
                    ''
                )
            ).scene,
            MM_PER_METER
        ),
    wrl: async (bytes) =>
        sceneTriangles(
            new VRMLLoader().parse(new TextDecoder().decode(bytes), ''),
            1
        ),
    step: stepTriangles
}

/**
 * Tells whether a triangle covers a point.
 * @param {number[][]} triangle Corners on a face.
 * @param {number[]} point Point on the face.
 * @returns {boolean}
 */
function covers(triangle, [x, y]) {
    const turns = triangle.map(([ax, ay], index) => {
        const [bx, by] = triangle[(index + 1) % 3]
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    })
    return (
        turns.every((turn) => turn >= -1e-6) ||
        turns.every((turn) => turn <= 1e-6)
    )
}

/**
 * Measures the outermost copper of one face in every cell of the board.
 * @param {number[][][]} triangles Triangles of the file, with the board around the origin.
 * @param {1 | -1} up Direction the face looks to.
 * @returns {Map<string, { box: number[], isCovered: (point: number[]) => boolean }>} Copper by `column,row`.
 */
function faceCopper(triangles, up) {
    let height = -Infinity
    for (const corner of triangles.flat()) {
        height = Math.max(height, corner[1] * up)
    }
    const cells = new Map()
    for (const triangle of triangles) {
        if (triangle.some(([, y]) => Math.abs(y * up - height) > 0.004)) {
            continue
        }
        const corners = triangle.map(([x, , z]) => [
            x + (SHAPES.length * CELL) / 2,
            z + (5 * CELL) / 2
        ])
        const [column, row] = [0, 1].map((axis) =>
            Math.floor(
                corners.reduce((sum, corner) => sum + corner[axis], 0) /
                    3 /
                    CELL
            )
        )
        const key = column + ',' + row
        cells.set(key, [
            ...(cells.get(key) || []),
            corners.map(([x, y]) => [x - column * CELL, y - row * CELL])
        ])
    }
    return new Map(
        [...cells].map(([key, faces]) => {
            const [xs, ys] = [0, 1].map((axis) =>
                faces.flat().map((corner) => corner[axis])
            )
            return [
                key,
                {
                    box: [
                        Math.min(...xs),
                        Math.min(...ys),
                        Math.max(...xs),
                        Math.max(...ys)
                    ],
                    isCovered: (point) =>
                        faces.some((face) => covers(face, point))
                }
            ]
        })
    )
}

for (const format of Object.keys(READERS)) {
    test(`exported ${format.toUpperCase()} files hold every copper drawing of KiCad boards`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: madeBoard(),
            renderFallbackBodies: false
        })
        const triangles = await READERS[format](new Uint8Array(bytes))

        for (const [up, rows] of [
            [1, [0, 3]],
            [-1, [1, 4]]
        ]) {
            const copper = faceCopper(triangles, up)
            // Neither the other face nor the inner layer shows here.
            assert.deepEqual(
                [...copper.keys()].sort(),
                rows
                    .flatMap((row) =>
                        SHAPES.map((_, column) => column + ',' + row)
                    )
                    .sort()
            )
            for (const row of rows) {
                SHAPES.forEach(([type, , fill, line, isCovered], column) => {
                    const cell = copper.get(column + ',' + row)
                    const name = `${type}, fill ${fill}, row ${row}`
                    // Sharp corners and slanted ends reach less far than round ones.
                    line.forEach((value, side) => {
                        const edge = value + (side < 2 ? -WIDTH : WIDTH) / 2
                        assert.ok(
                            Math.abs(cell.box[side] - edge) < 0.03,
                            `${name}: ${cell.box} around ${line}`
                        )
                    })
                    const middle = [
                        (line[0] + line[2]) / 2,
                        (line[1] + line[3]) / 2
                    ]
                    assert.equal(cell.isCovered(middle), isCovered, name)
                })
            }
        }
    })
}
