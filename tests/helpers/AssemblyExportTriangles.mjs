import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLLoader } from 'three/examples/jsm/loaders/VRMLLoader.js'
import { ReadStepFile } from 'trislate'

// The GLTF loader reports its progress with an event that Node.js does not have.
globalThis.ProgressEvent ??= class extends Event {}

const MM_PER_METER = 1000

/**
 * Finds the outer faces of drawings on a board without pads or parts.
 * In GLB the fills lie 6.35 µm below the strokes. Check the two planes
 * separately so sloping walls never contribute to the drawing.
 * @param {number[][][]} triangles Exported triangles in millimeters.
 * @param {number} up Outward direction on the vertical axis.
 * @param {boolean} separateCopper Whether the drawing has two copper planes.
 * @returns {number[][][]} Triangles on the drawing planes.
 */
export function drawingFaces(triangles, up, separateCopper) {
    let height = -Infinity
    for (const corner of triangles.flat()) {
        height = Math.max(height, corner[1] * up)
    }
    const heights = separateCopper ? [height, height - 0.00635] : [height]
    const tolerance = separateCopper ? 0.00001 : 0.004
    return heights.flatMap((plane) =>
        triangles.filter((triangle) =>
            triangle.every(([, y]) => Math.abs(y * up - plane) < tolerance)
        )
    )
}

/**
 * Lists the triangles of a loaded scene, or of a group of the 3D view.
 * @param {object} scene Scene or group.
 * @param {number} scale Millimeters per unit.
 * @returns {number[][][]} Triangles in millimeters. Exported boards have their height on `y`, and the 3D view has it on `z`.
 */
export function sceneTriangles(scene, scale) {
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
 * Lists the triangles of a STEP file as the importer of the 3D view reads them.
 * @param {Uint8Array} bytes File.
 * @returns {Promise<number[][][]>} Triangles in millimeters with the height on `y`.
 */
async function stepTriangles(bytes) {
    const { meshes } = await ReadStepFile(bytes)
    return meshes.flatMap((mesh) => {
        const { array } = mesh.attributes.position
        const corners = Array.from(mesh.index.array, (corner) =>
            array.slice(corner * 3, corner * 3 + 3)
        )
        return Array.from({ length: corners.length / 3 }, (_, index) =>
            corners.slice(index * 3, index * 3 + 3)
        )
    })
}

/** Reads exported boards by format, as triangles in millimeters with the height on `y`. */
export const ASSEMBLY_READERS = {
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
export function covers(triangle, [x, y]) {
    const turns = triangle.map(([ax, ay], index) => {
        const [bx, by] = triangle[(index + 1) % 3]
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    })
    // Corners on one line cover nothing. Their turns are 0 all along that line.
    if (Math.abs(turns.reduce((sum, turn) => sum + turn, 0)) < 1e-5) {
        return false
    }
    return (
        turns.every((turn) => turn >= -1e-6) ||
        turns.every((turn) => turn <= 1e-6)
    )
}
