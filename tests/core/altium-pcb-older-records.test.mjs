import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const VIA = { storage: 'Vias6', type: 3, layer: 74, sizes: [203, 321] }
const FILL = { storage: 'Fills6', type: 6, layer: 1, sizes: [42, 46, 50] }

/**
 * Encodes a drawn object as a native record.
 * @param {{ type: number, layer: number }} kind Kind of the object.
 * @param {number} size Bytes that the version of the format holds.
 * @param {number[]} lengths Lengths in mil behind the common head.
 * @returns {Uint8Array}
 */
function record({ type, layer }, size, lengths) {
    const bytes = new Uint8Array(5 + size)
    const view = new DataView(bytes.buffer)

    bytes[0] = type
    view.setUint32(1, size, true)
    bytes[5] = layer
    bytes[6] = 4
    // No net, polygon, or part.
    bytes.fill(0xff, 5 + 3, 5 + 13)
    lengths.forEach((length, index) =>
        view.setInt32(5 + 13 + index * 4, length * 10000, true)
    )
    if (type === VIA.type) {
        // First and last copper layer.
        bytes[5 + 29] = 1
        bytes[5 + 30] = 32
    }

    return bytes
}

/**
 * Opens a fake native board with three objects of one kind and counts those
 * that its picture shows.
 * @param {{ storage: string, type: number, layer: number }} kind Kind of the objects.
 * @param {number} size Bytes of every record.
 * @param {(index: number) => number[]} lengths Lengths of an object in mil.
 * @param {string} primitive Name of the kind in the picture.
 * @returns {number}
 */
function drawn(kind, size, lengths, primitive) {
    const documentModel = EcadParserService.parseArrayBuffer(
        'made/older.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
            outline: [
                { x: 0, y: 0 },
                { x: 1000, y: 0 },
                { x: 1000, y: 600 },
                { x: 0, y: 600 }
            ],
            records: {
                [kind.storage]: [0, 1, 2].map((index) =>
                    record(kind, size, lengths(index))
                )
            }
        })
    )
    const keys = EcadRendererService.renderPcb(documentModel).matchAll(
        new RegExp(`data-element-key="(pcb-${primitive}-\\d+)"`, 'gu')
    )

    return new Set([...keys].map(([, key]) => key)).size
}

test('Altium boards of earlier versions show their vias and fills', () => {
    for (const size of VIA.sizes) {
        const place = (index) => [200 + index * 200, 300, 30, 14]
        assert.equal(drawn(VIA, size, place, 'via'), 3, `via of ${size} bytes`)
    }
    for (const size of FILL.sizes) {
        const corners = (index) => [
            100 + index * 300,
            100,
            250 + index * 300,
            400
        ]
        assert.equal(
            drawn(FILL, size, corners, 'fill'),
            3,
            `fill of ${size} bytes`
        )
    }
})
