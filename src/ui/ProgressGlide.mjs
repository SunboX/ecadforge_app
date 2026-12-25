/** Milliseconds in which the bar catches up with a report that is ahead of it. */
const CATCH_UP = 150

/**
 * Milliseconds for which a bar that has to slow down keeps its earlier course.
 * The browser goes on with that one until the page has finished a picture, and
 * would lead the bar back afterwards.
 */
const HAND_OVER = 50

/** Share of the way to the end that the bar covers ever more slowly, at least. */
const SOFT_END = 0.5

/** Points of the way that gets slower, each about twice as far in time as the one before. */
const SLOWDOWN = [0.25, 0.5, 1, 2, 4, 8, 16]

/**
 * Moves a progress bar on between two reports. A single step can take seconds
 * without a report, and the page can neither hear nor draw while it works
 * itself. So every report leads to a course for all the time that follows: at
 * an even speed to the end of the running step, and ever more slowly beyond it.
 * The course never leads back and never to the end of the bar.
 */
export class ProgressGlide {
    /** @type {{ time: number, position: number }[]} Course that the bar follows. */
    #course = [{ time: 0, position: 0 }]

    /** @type {{ time: number, position: number }[] | null} Course of the last report, which does not know where the bar is. */
    #expected = null

    /**
     * Takes over a report.
     * @param {number} fraction Share of the loading time that is over, from 0 to 1.
     * @param {{ stepEnd: number, rest: number } | undefined} pace Share when the running step ends, and the milliseconds until the load ends. Without it the bar stands still until the next report.
     * @param {number} now Time in milliseconds.
     * @returns {void}
     */
    report(fraction, pace, now) {
        const start = { time: now, position: fraction }
        this.#expected =
            pace?.rest > 0 && fraction < 1
                ? [start, ...ProgressGlide.#expect(fraction, pace, now)]
                : [start]
    }

    /**
     * Leads the bar from where it is to the course of the last report. Called
     * right before the bar is drawn, because a busy page may have shown the
     * earlier course for a long time after the report.
     * @param {number} now Time in milliseconds.
     * @returns {boolean} Whether there is a new course.
     */
    turn(now) {
        const expected = this.#expected
        if (!expected) return false
        this.#expected = null

        const later = now + HAND_OVER
        const course = ProgressGlide.#lead(expected, this.at(now), now)
        this.#course =
            ProgressGlide.#positionAt(course, later) < this.at(later)
                ? [
                      ...this.course(now).filter(({ time }) => time < later),
                      ...ProgressGlide.#lead(expected, this.at(later), later)
                  ]
                : course

        return true
    }

    /**
     * Returns the course from now on.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]} Points with straight ways between them, the first one at this time.
     */
    course(now) {
        return ProgressGlide.#from(this.#course, now)
    }

    /**
     * Returns where the bar is.
     * @param {number} now Time in milliseconds.
     * @returns {number} Position from 0 to 1.
     */
    at(now) {
        return ProgressGlide.#positionAt(this.#course, now)
    }

    /**
     * Tells whether the bar still moves without another report.
     * @param {number} now Time in milliseconds.
     * @returns {boolean}
     */
    isMoving(now) {
        return this.#course.at(-1).time > now
    }

    /**
     * Expects how the load goes on when no other report comes.
     * @param {number} fraction Share of the loading time that is over.
     * @param {{ stepEnd: number, rest: number }} pace End of the running step and time until the load ends.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]}
     */
    static #expect(fraction, { stepEnd, rest }, now) {
        const speed = (1 - fraction) / rest
        const bend = Math.min(
            Math.max(fraction, stepEnd),
            1 - SOFT_END * (1 - fraction)
        )
        const room = 1 - bend
        const time = now + (bend - fraction) / speed

        return [
            { time, position: bend },
            ...SLOWDOWN.map((stage) => ({
                time: time + (stage * room) / speed,
                position: bend + (room * stage) / (1 + stage)
            }))
        ]
    }

    /**
     * Leads the bar on from a position, to a course or along with it.
     * @param {{ time: number, position: number }[]} expected Course of the load.
     * @param {number} position Position of the bar.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]}
     */
    static #lead(expected, position, now) {
        const target = ProgressGlide.#positionAt(expected, now)

        return position > target
            ? ProgressGlide.#slowDown(expected, position, target, now)
            : ProgressGlide.#catchUp(expected, position, now)
    }

    /**
     * Leads a bar that is behind to a course within a short time.
     * @param {{ time: number, position: number }[]} expected Course to reach.
     * @param {number} position Position of the bar.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]}
     */
    static #catchUp(expected, position, now) {
        return [
            { time: now, position },
            ...ProgressGlide.#from(expected, now + CATCH_UP)
        ]
    }

    /**
     * Lets a bar that is ahead go on more slowly, so that it does not come to
     * the end before the load does.
     * @param {{ time: number, position: number }[]} expected Course of the load.
     * @param {number} position Position of the bar.
     * @param {number} target Position of the load.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]}
     */
    static #slowDown(expected, position, target, now) {
        const scale = (1 - position) / (1 - target)

        return ProgressGlide.#from(expected, now).map((point) => ({
            time: point.time,
            position: position + (point.position - target) * scale
        }))
    }

    /**
     * Cuts off the part of a course that is over.
     * @param {{ time: number, position: number }[]} course Course.
     * @param {number} now Time in milliseconds.
     * @returns {{ time: number, position: number }[]}
     */
    static #from(course, now) {
        return [
            { time: now, position: ProgressGlide.#positionAt(course, now) },
            ...course.filter(({ time }) => time > now)
        ]
    }

    /**
     * Returns the position of a course at a time.
     * @param {{ time: number, position: number }[]} course Course.
     * @param {number} now Time in milliseconds.
     * @returns {number}
     */
    static #positionAt(course, now) {
        const next = course.findIndex(({ time }) => time > now)
        if (next === -1) return course.at(-1).position
        if (next === 0) return course[0].position

        const from = course[next - 1]
        const to = course[next]
        const share = (now - from.time) / (to.time - from.time)

        return from.position + share * (to.position - from.position)
    }
}
