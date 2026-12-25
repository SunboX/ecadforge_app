import assert from 'node:assert/strict'
import test from 'node:test'

import { ProgressFill } from '../../src/ui/ProgressFill.mjs'
import { FakeLoadBar } from '../helpers/FakeLoadBar.mjs'

test('the browser gets the whole course, so that it moves the bar alone', () => {
    const bar = new FakeLoadBar()

    new ProgressFill(bar.fill).move([
        { time: 1000, position: 0.2 },
        { time: 2000, position: 0.5 },
        { time: 5000, position: 0.8 }
    ])

    const [course] = bar.courses
    assert.deepEqual(course.frames, [
        { offset: 0, transform: 'scaleX(0.2)' },
        { offset: 0.25, transform: 'scaleX(0.5)' },
        { offset: 1, transform: 'scaleX(0.8)' }
    ])
    assert.equal(course.duration, 4000)
    assert.equal(course.fill, 'both')
    // Not with the next picture, which a busy page draws much later.
    assert.equal(course.startTime, 1000)
})

test('a new course takes over from the earlier one', () => {
    const bar = new FakeLoadBar()
    const fill = new ProgressFill(bar.fill)
    fill.move([
        { time: 1000, position: 0 },
        { time: 2000, position: 0.5 }
    ])
    bar.now = 1500
    fill.move([
        { time: 1500, position: 0.25 },
        { time: 2500, position: 0.3 }
    ])

    assert.deepEqual(
        bar.courses.map(({ isCanceled }) => isCanceled),
        [true, false]
    )
    assert.equal(bar.position, 0.25)
})

test('a bar that waits needs no course', () => {
    const bar = new FakeLoadBar()
    const fill = new ProgressFill(bar.fill)
    fill.move([
        { time: 1000, position: 0 },
        { time: 2000, position: 0.5 }
    ])
    fill.move([{ time: 2000, position: 0.5 }])

    assert.equal(bar.courses.length, 1)
    assert.equal(bar.courses[0].isCanceled, true)
    assert.equal(bar.fill.style.transform, 'scaleX(0.5)')
})
