import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const ARC_TYPE = 1
const ARC_SIZE = 60
const TOP = 1
const WIDTH = 1000
const HEIGHT = 600
const CENTER = { x: 400, y: 300 }
const RADIUS = 100

/**
 * Encodes an arc as a native record.
 * @param {number} startAngle First angle in degrees, against the clock.
 * @param {number} endAngle Last angle in degrees.
 * @returns {Uint8Array}
 */
function record(startAngle, endAngle) {
    const bytes = new Uint8Array(5 + ARC_SIZE)
    const view = new DataView(bytes.buffer)

    bytes[0] = ARC_TYPE
    view.setUint32(1, ARC_SIZE, true)
    bytes[5] = TOP
    bytes[6] = 4
    // No net, polygon, or part.
    bytes.fill(0xff, 5 + 3, 5 + 13)
    for (const [index, length] of [CENTER.x, CENTER.y, RADIUS].entries()) {
        view.setInt32(5 + 13 + index * 4, length * 10000, true)
    }
    view.setFloat64(5 + 25, startAngle, true)
    view.setFloat64(5 + 33, endAngle, true)
    view.setInt32(5 + 41, 10 * 10000, true)

    return bytes
}

/**
 * Opens a fake native board with one arc and reads the arc from its picture.
 * @param {number[]} angles First and last angle of the arc.
 * @param {'top' | 'bottom'} side Side that the picture shows.
 * @returns {{ x: number, y: number, isLarge: boolean, isClockwise: boolean }} Place of the first point and the way from there.
 */
function drawn(angles, side) {
    const markup = EcadRendererService.renderPcb(
        EcadParserService.parseArrayBuffer(
            'made/arcs.PcbDoc',
            createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
                outline: [
                    { x: 0, y: 0 },
                    { x: WIDTH, y: 0 },
                    { x: WIDTH, y: HEIGHT },
                    { x: 0, y: HEIGHT }
                ],
                records: { Arcs6: [record(...angles)] }
            })
        ),
        { side }
    )
    const paths = [
        ...markup.matchAll(
            / d="M (\S+) (\S+) A 100 100 0 ([01]) ([01]) \S+ \S+"/gu
        )
    ]
    assert.equal(paths.length, 1)
    const [, x, y, isLarge, isClockwise] = paths[0].map(Number)

    return {
        x,
        y,
        isLarge: Boolean(isLarge),
        isClockwise: Boolean(isClockwise)
    }
}

test('arcs of Altium boards follow their stored way on both sides', () => {
    for (const [startAngle, endAngle, isLarge] of [
        [0, 90, false],
        [90, 270, false],
        [270, 90, false],
        [0, 270, true],
        [120, 30, true]
    ]) {
        const radians = (startAngle * Math.PI) / 180
        const x = CENTER.x + RADIUS * Math.cos(radians)
        const y = HEIGHT - CENTER.y - RADIUS * Math.sin(radians)

        for (const side of ['top', 'bottom']) {
            const isBelow = side === 'bottom'
            const arc = drawn([startAngle, endAngle], side)
            const message = `${startAngle} to ${endAngle} from the ${side}`

            assert.ok(Math.abs(arc.x - (isBelow ? WIDTH - x : x)) < 1, message)
            assert.ok(Math.abs(arc.y - y) < 1, message)
            assert.equal(arc.isLarge, isLarge, message)
            assert.equal(arc.isClockwise, isBelow, message)
        }
    }
})
