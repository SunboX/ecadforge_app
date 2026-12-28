import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { ReadStepFile } from 'trislate'
import { DemoProjectRegistry } from '../src/DemoProjectRegistry.mjs'
import { EcadParserService } from '../src/core/ecad/EcadParserService.mjs'

/**
 * Reads the 3D models that the bundled Altium board carries.
 * @returns {Promise<{ name: string, checksum: number, payloadText: string }[]>}
 */
async function demoModels() {
    const { name, path } = DemoProjectRegistry.get('altium').files.find(
        (file) => file.name.endsWith('.PcbDoc')
    )
    const bytes = await readFile(new URL('../src' + path, import.meta.url))
    const document = EcadParserService.parseArrayBuffer(
        name,
        new Uint8Array(bytes).buffer
    )
    return AltiumExtensionResolver.nativeModel(document).pcb.embeddedModels
}

/**
 * Counts the faces of a model by the kind of material that their color stands for.
 * @param {{ payloadText: string }} model Embedded model.
 * @returns {Promise<Record<string, number>>}
 */
async function facesByMaterial(model) {
    const { meshes } = await ReadStepFile(
        new TextEncoder().encode(model.payloadText)
    )
    const counts = { gold: 0, silver: 0, black: 0, other: 0 }
    for (const mesh of meshes) {
        for (const face of mesh.brep_faces) {
            const [red, green, blue] = face.color ?? mesh.color
            const neutral = Math.max(red, green, blue) * 0.85 < blue
            if (red > 0.5 && green < red * 0.8 && blue < red * 0.2) {
                counts.gold += 1
            } else if (neutral && red > 0.4 && red < 0.7) {
                counts.silver += 1
            } else if (neutral && red < 0.05) {
                counts.black += 1
            } else {
                counts.other += 1
            }
        }
    }
    return counts
}

/**
 * Measures the extent of one body.
 * @param {{ attributes: { position: { array: ArrayLike<number> } } }} mesh Body of a model.
 * @returns {{ min: number[], max: number[] }}
 */
function bounds(mesh) {
    const points = mesh.attributes.position.array
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let index = 0; index < points.length; index += 1) {
        const axis = index % 3
        min[axis] = Math.min(min[axis], points[index])
        max[axis] = Math.max(max[axis], points[index])
    }
    return { min, max }
}

/**
 * Collects the distinct colors of a model.
 * @param {{ payloadText: string }} model Embedded model.
 * @returns {Promise<Set<string>>}
 */
async function tones(model) {
    const { meshes } = await ReadStepFile(
        new TextEncoder().encode(model.payloadText)
    )
    return new Set(
        meshes.flatMap((mesh) =>
            mesh.brep_faces.map((face) => String(face.color ?? mesh.color))
        )
    )
}

test('the USB socket of the Altium demo has a metal shell, a black insulator, and gold contacts', async () => {
    const socket = (await demoModels()).find(({ name }) => /USB/u.test(name))
    const { gold, silver, black, other } = await facesByMaterial(socket)

    assert.ok(silver > gold && silver > black)
    // Five equal contacts.
    assert.ok(gold > 0 && gold % 5 === 0)
    assert.ok(black > 0)
    assert.equal(other, 0)
})

test('the radio module of the Altium demo has gold pads and lettering on its shield', async () => {
    const module = (await demoModels()).find(({ name }) => /ESP/u.test(name))
    const { meshes } = await ReadStepFile(
        new TextEncoder().encode(module.payloadText)
    )
    const { gold } = await facesByMaterial(module)
    assert.ok(gold > 400)

    // The marking lies in the top plane of the shield and has its own color.
    const shield = meshes.find(
        (mesh) => mesh.brep_faces.length > 100 && /CORE/u.test(mesh.name)
    )
    const tones = new Set(shield.brep_faces.map((face) => String(face.color)))
    assert.equal(tones.size, 2)
})

test('the radio module of the Altium demo has no hidden parts beneath its shield', async () => {
    const module = (await demoModels()).find(({ name }) => /ESP/u.test(name))
    const { meshes } = await ReadStepFile(
        new TextEncoder().encode(module.payloadText)
    )
    const boxes = meshes.map((mesh) => bounds(mesh))
    // The shield is the highest body, everything else lies on the module board.
    const shield = boxes.reduce((a, b) => (b.max[2] > a.max[2] ? b : a))

    assert.ok(boxes.length > 1)
    for (const box of boxes.filter((entry) => entry !== shield)) {
        const isInside = [0, 1].every(
            (axis) =>
                box.min[axis] > shield.min[axis] &&
                box.max[axis] < shield.max[axis]
        )
        assert.ok(!isInside, JSON.stringify(box))
    }
})

test('the small parts of the Altium demo carry the markings of real parts', async () => {
    const models = await demoModels()
    // Leads or lid, housing, and marking, each with its own tone. The chip has
    // a dark dot at its first pin as well, the crystal a gold frame and a base.
    const expected = [
        [/SOP-16/u, 4],
        [/SOT23-5/u, 3],
        [/SOT23-3/u, 3],
        [/DO-214/u, 3],
        [/Tantalum/u, 4],
        [/Crystal/u, 4]
    ]

    for (const [pattern, count] of expected) {
        const parts = models.filter(({ name }) => pattern.test(name))
        assert.ok(parts.length > 0, String(pattern))
        for (const part of parts) {
            assert.equal((await tones(part)).size, count, part.name)
        }
    }
})

test('chip resistors and capacitors of the Altium demo have no lettering', async () => {
    const models = await demoModels()
    const resistors = models.filter(({ name }) => / Res\./u.test(name))
    const capacitors = models.filter(({ name }) => / Cap\./u.test(name))
    assert.ok(resistors.length > 0 && capacitors.length > 0)

    // Tinned ends and ceramics, resistors with a dark coat on top.
    for (const part of resistors) assert.equal((await tones(part)).size, 3)
    for (const part of capacitors) assert.equal((await tones(part)).size, 2)
})
