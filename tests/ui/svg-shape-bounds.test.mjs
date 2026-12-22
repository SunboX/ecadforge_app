import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgAffineMatrix } from '../../src/ui/SvgAffineMatrix.mjs'
import { SvgShapeBoundsResolver } from '../../src/ui/SvgShapeBoundsResolver.mjs'
import { SvgTagAttributes } from '../../src/ui/SvgTagAttributes.mjs'

/**
 * Checks the area of one shape.
 * @param {[string, string, string, number?]} shape Tag name, attributes, transform, and line width.
 * @param {[number, number, number, number]} expected Left, top, right, and bottom end.
 * @returns {void}
 */
function assertArea([name, attributes, transform, strokeWidth = 0], expected) {
    const area = SvgShapeBoundsResolver.resolve(
        name,
        attributes,
        SvgAffineMatrix.parse(transform),
        strokeWidth
    )

    assert.ok(area, attributes)
    ;[area.minX, area.minY, area.maxX, area.maxY].forEach((value, index) =>
        assert.ok(
            Math.abs(value - expected[index]) < 1e-3,
            `${attributes} ${transform}: ${JSON.stringify(area)}`
        )
    )
}

test('attributes are read by their whole name', () => {
    const tag =
        '<rect data-x="7" stroke-width="0.16" data-width="9" x="1" width="3" height=""/>'

    assert.equal(SvgTagAttributes.number(tag, 'width'), 3)
    assert.equal(SvgTagAttributes.number(tag, 'x'), 1)
    assert.equal(SvgTagAttributes.number(tag, 'height'), null)
    assert.equal(SvgTagAttributes.text(tag, 'y'), null)
})

test('areas of shapes follow turns, moves, and mirrors', () => {
    const root = Math.SQRT1_2

    assertArea(
        ['rect', ' x="1" y="2" width="4" height="2"', 'rotate(90 1 2)'],
        [-1, 2, 1, 6]
    )
    assertArea(
        [
            'rect',
            ' x="-2" y="-1" width="4" height="2" rx="1"',
            'translate(10 0) rotate(45)'
        ],
        [9 - root, -1 - root, 11 + root, 1 + root]
    )
    assertArea(
        ['circle', ' cx="2" cy="0" r="1"', 'translate(10 0) scale(-1 1)'],
        [7, -1, 9, 1]
    )
    assertArea(
        ['circle', ' cx="2" cy="0" r="1"', 'rotate(45)'],
        [2 * root - 1, 2 * root - 1, 2 * root + 1, 2 * root + 1]
    )
    assertArea(
        ['line', ' x1="0" y1="0" x2="4" y2="0"', 'rotate(-90)', 1],
        [-0.5, -4.5, 0.5, 0.5]
    )
    assertArea(['polygon', ' points="0,0 4,0 4,-2"', 'scale(2)'], [0, -4, 8, 0])
})

test('areas of paths follow arcs and curves below a transform', () => {
    // The upper half of a circle around 5, 0.
    const half = ' data-d="M 90 90" d="M 0 0 A 5 5 0 0 1 10 0"'

    assertArea(['path', half, ''], [0, -5, 10, 0])
    assertArea(['path', half, 'rotate(90)'], [0, 0, 5, 10])
    assertArea(['path', half, 'scale(-1 1)'], [-10, -5, 0, 0])
    assertArea(
        ['path', half, 'rotate(45 5 0)'],
        [5 - 5 * Math.SQRT1_2, -5, 10, 5 * Math.SQRT1_2]
    )
    assertArea(['path', ' d="m 1 1 2 0 v 3 h -4 z"', ''], [-1, 1, 3, 4])
    assertArea(['path', ' d="M0 0Q1 2 2 0T4 0"', ''], [0, -2, 4, 2])
})

test('shapes without an area are left out', () => {
    for (const [name, attributes] of [
        ['rect', ' x="1" y="1" width="0" height="2"'],
        ['circle', ' cx="1" cy="1"'],
        ['path', ' d=""'],
        ['polygon', '']
    ]) {
        assert.equal(
            SvgShapeBoundsResolver.resolve(
                name,
                attributes,
                SvgAffineMatrix.IDENTITY,
                1
            ),
            null
        )
    }
    assert.equal(SvgAffineMatrix.parse('turn(3)'), null)
})
