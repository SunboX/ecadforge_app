import assert from 'node:assert/strict'
import test from 'node:test'

import { ProgressGlide } from '../../src/ui/ProgressGlide.mjs'

/** Milliseconds after which the bar has caught up with a report. */
const CAUGHT_UP = 150

/** Milliseconds after which the browser surely shows a new course. */
const HANDED_OVER = 50

/**
 * Compares two positions.
 * @param {number} actual Position of the bar.
 * @param {number} expected Expected position.
 * @returns {void}
 */
function assertNear(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' for ' + expected)
}

/**
 * Starts a bar with one report.
 * @param {number} fraction Share of the loading time that is over.
 * @param {{ stepEnd: number, rest: number } | undefined} pace End of the running step and time until the load ends.
 * @param {number} now Time in milliseconds.
 * @returns {ProgressGlide}
 */
function glideFrom(fraction, pace, now) {
    const glide = new ProgressGlide()
    glide.report(fraction, pace, now)
    glide.turn(now)

    return glide
}

test('the bar moves on evenly until the running step ends', () => {
    // 20 % are over after 2 s, and the step ends with 60 % after 6 s.
    const glide = glideFrom(0.2, { stepEnd: 0.6, rest: 8000 }, 2000)

    assert.equal(glide.at(2000), 0)
    assertNear(glide.at(3000), 0.3)
    assertNear(glide.at(5000), 0.5)
    assertNear(glide.at(6000), 0.6)
})

test('a step that takes longer slows the bar down, but does not stop it', () => {
    const glide = glideFrom(0.2, { stepEnd: 0.6, rest: 8000 }, 2000)
    const positions = [5000, 6000, 7000, 8000, 9000, 10000, 11000].map((time) =>
        glide.at(time)
    )
    const ways = positions.slice(1).map((x, i) => x - positions[i])

    assertNear(ways[0], 0.1)
    assert.ok(
        ways.every((way, i) => way > 0 && way < (ways[i - 1] ?? 1) + 1e-9)
    )
    assert.ok(ways.at(-1) < 0.05)
    assert.ok(glide.isMoving(60000))
    assert.ok(glide.at(1e9) < 1)
})

test('the bar never stands still for a tenth of a load that sends no other report', () => {
    // Also when the load takes five times as long as the report expects.
    for (const time of [500, 1000, 2000, 5000]) {
        const glide = glideFrom(0, { stepEnd: 0.1, rest: 1000 }, 0)
        for (let now = 0; now < 0.9 * time; now += 10) {
            const way = glide.at(now + time / 10) - glide.at(now)
            assert.ok(way >= 0.01, way + ' at ' + now + ' of ' + time)
        }
    }
})

test('a busy page goes on from where the browser has moved the bar', () => {
    const glide = glideFrom(0.1, { stepEnd: 0.9, rest: 9000 }, 1000)

    // The load turns out to be slower, and the page draws only a second later.
    glide.report(0.2, { stepEnd: 0.9, rest: 40000 }, 2000)
    assertNear(glide.at(3000), 0.3)
    assert.equal(glide.turn(3000), true)
    assertNear(glide.at(3000), 0.3)

    // The bar is ahead and keeps a place for all that is still to come.
    assert.ok(glide.at(4000) > 0.31)
    assert.ok(glide.at(4000) < 0.33)
    assert.ok(glide.at(42000) < 1)
    assert.equal(glide.turn(3010), false)
})

test('a bar that slows down does so when the browser shows the new course', () => {
    const report = [0, { stepEnd: 0.9, rest: 1000 }, 0]
    const earlier = glideFrom(...report)
    const glide = glideFrom(...report)

    // The browser goes on with the earlier course until the page has finished
    // the picture. A slower course from now on would lead the bar back then.
    glide.report(0.1, { stepEnd: 0.2, rest: 9000 }, 200)
    glide.turn(200)

    const shown = 200 + HANDED_OVER
    assertNear(glide.at(shown - 20), earlier.at(shown - 20))
    assertNear(glide.at(shown), earlier.at(shown))
    assert.ok(glide.at(shown + 100) > earlier.at(shown))
    assert.ok(glide.at(shown + 100) < earlier.at(shown + 100) - 0.05)
})

test('a bar that is behind catches up with the report at once', () => {
    const glide = glideFrom(0.1, { stepEnd: 0.2, rest: 90000 }, 0)

    glide.report(0.5, { stepEnd: 0.9, rest: 5000 }, 1000)
    glide.turn(1000)

    assertNear(glide.at(1000), 0.1 + 0.9 / 90)
    assertNear(glide.at(1000 + CAUGHT_UP), 0.5 + (0.5 * CAUGHT_UP) / 5000)
    assertNear(glide.at(2000), 0.6)
})

test('without an estimate the bar waits where the report leads it', () => {
    const glide = glideFrom(0.4, undefined, 0)

    assertNear(glide.at(CAUGHT_UP), 0.4)
    assertNear(glide.at(60000), 0.4)
    assert.equal(glide.isMoving(CAUGHT_UP), false)
})

test('the end of the load fills the bar', () => {
    const glide = glideFrom(0.7, { stepEnd: 1, rest: 500 }, 0)

    glide.report(1, undefined, 400)
    glide.turn(400)

    assert.equal(glide.at(400 + CAUGHT_UP), 1)
    assert.equal(glide.isMoving(400 + CAUGHT_UP), false)
})

test('the bar goes neither back nor beyond its end, whatever is reported', () => {
    // Numbers that jump about, but are the same in every run.
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

    for (let load = 0; load < 200; load++) {
        const glide = new ProgressGlide()
        let now = 0
        let fraction = 0
        let position = 0
        for (let row = 0; row < 40; row++) {
            fraction = Math.min(1, fraction + random() * 0.05)
            const pace = { stepEnd: random(), rest: random() * 5000 }
            glide.report(fraction, random() < 0.2 ? undefined : pace, now)
            for (let picture = 0; picture < 8; picture++) {
                now += random() * 60
                if (random() < 0.4) {
                    const earlier = glide.at(now + HANDED_OVER)
                    glide.turn(now)
                    assert.ok(glide.at(now + HANDED_OVER) >= earlier - 1e-12)
                }
                const next = glide.at(now)
                assert.ok(next >= position - 1e-12 && next <= 1)
                position = next
            }
        }
    }
})

test('the course starts now and lists its points in order', () => {
    const glide = glideFrom(0.2, { stepEnd: 0.6, rest: 8000 }, 2000)
    const course = glide.course(4000)

    assert.equal(course[0].time, 4000)
    assertNear(course[0].position, 0.4)
    assert.ok(course.every(({ time }, i) => !i || time > course[i - 1].time))
    assertNear(course[1].time, 6000)
    assertNear(course[1].position, 0.6)
})
