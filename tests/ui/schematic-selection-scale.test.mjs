import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { FakeSchematicRows as Rows } from '../helpers/FakeSchematicRows.mjs'
import { SchematicAreaProbe as Probe } from '../helpers/SchematicAreaProbe.mjs'

/**
 * Builds two resistors and a capacitor close together, in text heights.
 * @param {number} unit Text height of the sheet.
 * @param {object} [shown] Kinds of rows that the sheet has.
 * @param {boolean} [shown.texts] Whether names are drawn.
 * @returns {object[]} Rows.
 */
function createParts(unit, { texts = true } = {}) {
    const box = (name, x, y, width, height) => [
        ...Rows.component(name, [{ id: name, x: x * unit, y: y * unit }]),
        {
            ...Rows.rect(name, x * unit, y * unit, width * unit, height * unit),
            stroke_width: 0
        },
        ...(texts
            ? [
                  Rows.text(name, name, x * unit, (y - 1) * unit, {
                      font_size: unit
                  })
              ]
            : [])
    ]

    return [
        ...box('R1', 20, 20, 6, 2),
        ...box('R2', 20, 26, 6, 2),
        ...box('C1', 32, 20, 6, 2)
    ]
}

/**
 * Renders one sheet and returns its only selection frame.
 * @param {object[]} rows Rows.
 * @param {string} key Selected component.
 * @returns {{ x: number, y: number, width: number, height: number }} Frame.
 */
function frameOf(rows, key) {
    const frames = Probe.frames(
        SchematicViewRenderer.render(Rows.document(...rows), key)
    )
    assert.equal(frames.length, 1)
    return frames[0]
}

/**
 * Verifies a frame keeps clear of the neighbors, whatever the unit of the sheet.
 */
test('a selection frame leaves the neighbors free on sheets of any unit', () => {
    for (const unit of [0.1, 0.18, 0.3, 0.8, 1.27, 10]) {
        for (const texts of [true, false]) {
            const frame = frameOf(createParts(unit, { texts }), 'R1')

            assert.ok(frame.x < 20 * unit && frame.y < 20 * unit)
            assert.ok(frame.x + frame.width > 26 * unit)
            assert.ok(frame.y + frame.height > 22 * unit)
            assert.ok(frame.x + frame.width < 32 * unit, 'C1 at ' + unit)
            assert.ok(frame.y + frame.height < 26 * unit, 'R2 at ' + unit)
        }
    }
})

/**
 * Verifies clicks beside a part count for it only close by.
 */
test('clicks in free space select nothing on sheets of small units', () => {
    const unit = 0.18
    const markup = SchematicViewRenderer.render(
        Rows.document(...createParts(unit))
    )
    const pick = (x, y) => Probe.pick(markup, x * unit, y * unit)

    assert.equal(pick(23, 21), 'R1')
    assert.equal(pick(35, 21), 'C1')
    assert.equal(pick(26.5, 21), 'R1')
    assert.equal(pick(29, 21), '')
    assert.equal(pick(23, 32), '')
})

/**
 * Verifies the margins of sheets in millimeters and in larger units.
 */
test('margins do not grow beyond those of sheets in millimeters', () => {
    for (const unit of [1.27, 2.54, 10]) {
        const frame = frameOf(createParts(unit), 'R1')
        const height = Math.max(2 * unit, 4) + 3.2

        assert.ok(Math.abs(frame.width - (6 * unit + 3.2)) < 0.01)
        assert.ok(Math.abs(frame.height - height) < 0.01)
    }
})

/**
 * Verifies small texts alone do not shrink the margins of a sheet whose pins
 * or symbols show its real scale.
 */
test('pins and symbols state the scale of a sheet with small texts', () => {
    const pins = [
        ...Rows.component('U1', [{ id: 'chip', x: 50, y: 50 }]),
        Rows.rect('chip', 50, 50, 5, 5),
        ...Rows.pin('U1', 1, 50, 51.27, 'left', {
            schematic_component_id: 'chip'
        }),
        ...Rows.pin('U1', 2, 50, 53.81, 'left', {
            schematic_component_id: 'chip'
        }),
        Rows.text('chip', 'U1', 50, 49, { font_size: 0.5 })
    ]
    const symbol = [
        ...Rows.component('U1', [{ id: 'chip', x: 50, y: 50 }]),
        Rows.rect('chip', 50, 50, 8, 8),
        Rows.text('chip', 'U1', 50, 49, { font_size: 0.5 })
    ]

    assert.ok(Math.abs(frameOf(pins, 'U1').x - (49.5 - 1.6)) < 0.01)
    assert.ok(Math.abs(frameOf(symbol, 'U1').x - (49.5 - 1.6)) < 0.01)
})
