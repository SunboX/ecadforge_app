import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentSummary } from '../../src/core/ecad/EcadDocumentSummary.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const TRACK_TYPE = 4
const TRACK_SIZE = 45
const TOP = 1
const BOTTOM = 32

/**
 * Encodes a straight track as a native record.
 * @param {{ layer: number, x: number, isKeepout?: boolean }} track Layer, place in mil, and whether it only keeps other objects away.
 * @returns {Uint8Array}
 */
function record({ layer, x, isKeepout = false }) {
    const bytes = new Uint8Array(5 + TRACK_SIZE)
    const view = new DataView(bytes.buffer)

    bytes[0] = TRACK_TYPE
    view.setUint32(1, TRACK_SIZE, true)
    bytes[5] = layer
    bytes[6] = 4
    bytes[7] = isKeepout ? 2 : 0
    // No net, polygon, or part.
    bytes.fill(0xff, 5 + 3, 5 + 13)
    // Both ends and the width.
    for (const [index, length] of [x, 100, x, 300, 10].entries()) {
        view.setInt32(5 + 13 + index * 4, length * 10000, true)
    }

    return bytes
}

/**
 * Opens a fake native board and reads the number of tracks in its overview.
 * @param {{ layer: number, x: number, isKeepout?: boolean }[]} tracks Tracks of the board.
 * @returns {number}
 */
function countTracks(tracks) {
    return EcadDocumentSummary.resolve(
        EcadParserService.parseArrayBuffer(
            'made/tracks.PcbDoc',
            createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
                records: { Tracks6: tracks.map(record) }
            })
        )
    ).trackCount
}

test('keepouts of Altium boards do not count as tracks', () => {
    const tracks = [
        { layer: TOP, x: 100 },
        { layer: BOTTOM, x: 200 }
    ]
    const keepouts = [
        { layer: TOP, x: 300, isKeepout: true },
        { layer: BOTTOM, x: 400, isKeepout: true }
    ]

    assert.equal(countTracks(tracks), 2)
    assert.equal(countTracks([...tracks, ...keepouts]), 2)
})
