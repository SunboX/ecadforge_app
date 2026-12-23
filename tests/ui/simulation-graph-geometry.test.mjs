import assert from 'node:assert/strict'
import test from 'node:test'

import { SimulationGraphGeometry } from '../../src/ui/SimulationGraphGeometry.mjs'

const CHART = { width: 160, height: 56, padding: 6 }

/**
 * Draws a graph and returns its points as numbers.
 * @param {object} graph Transient graph element.
 * @returns {number[][]}
 */
function draw(graph) {
    return SimulationGraphGeometry.points(
        SimulationGraphGeometry.samples(graph),
        CHART
    )
        .split(' ')
        .filter(Boolean)
        .map((point) => point.split(',').map(Number))
}

/**
 * Verifies small signals and short simulations fill the chart.
 */
test('SimulationGraphGeometry fills the chart with every range', () => {
    const small = draw({
        current_levels: [0.01, 0.02, 0.015],
        timestamps_ms: [10, 10.01, 10.02]
    })
    const large = draw({
        voltage_levels: [-100, 100, 0],
        timestamps_ms: [0, 5000, 10000]
    })

    assert.deepEqual(small, [
        [6, 50],
        [80, 6],
        [154, 28]
    ])
    assert.deepEqual(large, small)
})

/**
 * Verifies samples without own times are spread evenly.
 */
test('SimulationGraphGeometry spreads samples without times evenly', () => {
    const expected = [
        [6, 50],
        [55.33, 6],
        [104.67, 50],
        [154, 6]
    ]

    assert.deepEqual(draw({ voltage_levels: [0, 1, 0, 1] }), expected)
    assert.deepEqual(
        draw({ voltage_levels: [0, 1, 0, 1], timestamps_ms: [0, 1] }),
        expected
    )
})

/**
 * Verifies constant signals and single samples give a line in the middle.
 */
test('SimulationGraphGeometry draws constant signals across the chart', () => {
    assert.deepEqual(draw({ voltage_levels: [5, 5] }), [
        [6, 28],
        [154, 28]
    ])
    assert.deepEqual(draw({ voltage_levels: [5] }), [
        [6, 28],
        [154, 28]
    ])
    assert.deepEqual(draw({ voltage_levels: [] }), [])
    assert.deepEqual(draw({}), [])
})

/**
 * Verifies entries that are no numbers leave no peaks in the line.
 */
test('SimulationGraphGeometry leaves out entries without a value', () => {
    assert.deepEqual(
        draw({
            voltage_levels: [2, null, 'none', 3],
            timestamps_ms: [0, 1, 2, 3]
        }),
        [
            [6, 50],
            [154, 6]
        ]
    )
})

/**
 * Verifies long graphs become short lines that keep every peak.
 */
test('SimulationGraphGeometry keeps the peaks of long graphs', () => {
    const levels = new Array(600_000).fill(0)
    levels[123_456] = 1
    levels[456_789] = -1
    const points = draw({ voltage_levels: levels })

    assert.ok(points.length < CHART.width * 4)
    assert.equal(points.filter(([, y]) => y === 6).length, 1)
    assert.equal(points.filter(([, y]) => y === 50).length, 1)
    assert.ok(points.every(([x], index) => !index || x >= points[index - 1][0]))
    assert.deepEqual([points[0][0], points.at(-1)[0]], [6, 154])
})
