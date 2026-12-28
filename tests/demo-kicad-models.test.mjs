import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { ReadStepFile } from 'trislate'
import { DemoProjectRegistry } from '../src/DemoProjectRegistry.mjs'

/**
 * Reads the bundled KiCad board and the archive with its 3D models.
 * @returns {Promise<{ board: string, models: Record<string, Uint8Array> }>}
 */
async function demo() {
    const { files } = DemoProjectRegistry.get('kicad')
    const [board, archive] = await Promise.all(
        [
            files.find(({ name }) => name.endsWith('.kicad_pcb')),
            files.find(({ role }) => role === 'models')
        ].map(({ path }) => readFile(new URL('../src' + path, import.meta.url)))
    )
    return { board: board.toString('utf8'), models: unzipSync(archive) }
}

/**
 * Counts the distinct colors of a model.
 * @param {Uint8Array} bytes Model file.
 * @returns {Promise<number>}
 */
async function toneCount(bytes) {
    const { meshes } = await ReadStepFile(bytes)
    assert.ok(meshes.length > 0)
    return new Set(
        meshes.flatMap((mesh) =>
            mesh.brep_faces.map((face) => String(face.color ?? mesh.color))
        )
    ).size
}

test('the KiCad demo carries exactly the models that its board refers to', async () => {
    const { board, models } = await demo()
    const names = [
        ...board.matchAll(/\(model "\$\{KIPRJMOD\}\/models\/([^"]+)"/gu)
    ].map((match) => match[1])

    assert.equal(names.length, 29)
    assert.deepEqual([...new Set(names)].sort(), Object.keys(models).sort())
})

test('the parts of the KiCad demo show leads, housing, and marking in their own tones', async () => {
    const { models } = await demo()
    // The memory and the controller have a dot at their first pin as well,
    // the crystal a base below its can. Resistors have a dark coat on ceramics.
    const expected = {
        'QFN-56-1EP_7x7mm_P0.4mm_EP3.2x3.2mm.step': 4,
        'SOIC-8_5.3x5.3mm_P1.27mm.step': 4,
        'Crystal_SMD_HC49-SD.step': 4,
        'SOT-223.step': 3,
        'USB_Micro-B.step': 3,
        'R_0402_1005Metric.step': 3,
        'C_0402_1005Metric.step': 2,
        'C_0402_1005Metric_NP0.step': 2,
        'C_0805_2012Metric.step': 2,
        'PinHeader_1x02_P2.54mm_Vertical.step': 2,
        'PinHeader_2x18_P2.54mm_Vertical.step': 2
    }

    assert.deepEqual(Object.keys(models).sort(), Object.keys(expected).sort())
    for (const [name, count] of Object.entries(expected)) {
        assert.equal(await toneCount(models[name]), count, name)
    }
})

test('every model of the KiCad demo states its license and that it was changed', async () => {
    const { models } = await demo()

    for (const [name, bytes] of Object.entries(models)) {
        const head = new TextDecoder().decode(bytes.subarray(0, 4000))
        assert.match(head, /CC-BY-SA 4\.0 License|MIT license/u, name)
        assert.match(head, /Changed for ECAD Forge on \d{4}-\d{2}-\d{2}/u, name)
    }
})
