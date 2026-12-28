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
