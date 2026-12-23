import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgViewportGeometry } from '../../src/ui/SvgViewportGeometry.mjs'

const WIDE_BOX = { left: 10, top: 20, width: 400, height: 100 }
const TALL_BOX = { left: 10, top: 20, width: 100, height: 400 }
const VIEW_BOX = { x: 5, y: 6, width: 50, height: 50 }

test('SvgViewportGeometry fits a viewBox into the middle by default', () => {
    for (const aspectRatio of [null, '', 'xMidYMid meet', 'unknown']) {
        assert.deepEqual(
            SvgViewportGeometry.resolve(WIDE_BOX, VIEW_BOX, aspectRatio),
            { left: 160, top: 20, scaleX: 2, scaleY: 2 }
        )
    }
    assert.deepEqual(SvgViewportGeometry.resolve(TALL_BOX, VIEW_BOX, null), {
        left: 10,
        top: 170,
        scaleX: 2,
        scaleY: 2
    })
})

test('SvgViewportGeometry aligns a viewBox at the sides', () => {
    const place = (box, aspectRatio) => {
        const { left, top } = SvgViewportGeometry.resolve(
            box,
            VIEW_BOX,
            aspectRatio
        )
        return [left, top]
    }

    assert.deepEqual(place(WIDE_BOX, 'xMinYMid'), [10, 20])
    assert.deepEqual(place(WIDE_BOX, 'xMaxYMin meet'), [310, 20])
    assert.deepEqual(place(TALL_BOX, 'xMidYMin'), [10, 20])
    assert.deepEqual(place(TALL_BOX, 'xMinYMax meet'), [10, 320])
})

test('SvgViewportGeometry fills the box when a viewBox may be cut', () => {
    assert.deepEqual(
        SvgViewportGeometry.resolve(WIDE_BOX, VIEW_BOX, 'xMidYMid slice'),
        { left: 10, top: -130, scaleX: 8, scaleY: 8 }
    )
    assert.deepEqual(
        SvgViewportGeometry.resolve(TALL_BOX, VIEW_BOX, 'xMaxYMid slice'),
        { left: -290, top: 20, scaleX: 8, scaleY: 8 }
    )
})

test('SvgViewportGeometry stretches a viewBox without a fixed ratio', () => {
    assert.deepEqual(SvgViewportGeometry.resolve(WIDE_BOX, VIEW_BOX, 'none'), {
        left: 10,
        top: 20,
        scaleX: 8,
        scaleY: 2
    })
})

test('SvgViewportGeometry has no place for empty boxes', () => {
    for (const size of [{ width: 0 }, { height: 0 }, { width: -1 }]) {
        assert.equal(
            SvgViewportGeometry.resolve(
                { ...WIDE_BOX, ...size },
                VIEW_BOX,
                null
            ),
            null
        )
        assert.equal(
            SvgViewportGeometry.resolve(
                WIDE_BOX,
                { ...VIEW_BOX, ...size },
                null
            ),
            null
        )
    }
})
