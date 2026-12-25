/**
 * Draws the filled part of a progress bar. The browser moves it along a course
 * by itself, so it goes on while the page is too busy to draw.
 */
export class ProgressFill {
    /** @type {HTMLElement} */
    #node

    /** @type {Animation | null} */
    #animation = null

    /** @param {HTMLElement} node Filled part, which is as wide as the whole bar. */
    constructor(node) {
        this.#node = node
    }

    /**
     * Sends the filled part on a course.
     * @param {{ time: number, position: number }[]} course Points with their times in milliseconds, as `performance.now()` counts them.
     * @returns {void}
     */
    move(course) {
        const start = course[0].time
        const duration = course.at(-1).time - start
        const previous = this.#animation
        this.#animation = null
        if (duration > 0) {
            this.#animation = this.#node.animate(
                course.map(({ time, position }) => ({
                    offset: (time - start) / duration,
                    transform: ProgressFill.#transform(position)
                })),
                { duration, fill: 'both' }
            )
            // Without it a busy page would begin the course much later.
            this.#animation.startTime = start
        } else {
            this.#node.style.transform = ProgressFill.#transform(
                course.at(-1).position
            )
        }
        previous?.cancel()
    }

    /**
     * Returns the transformation for a position. Browsers can scale an element
     * without the page, while a new width needs the layout of the page.
     * @param {number} position Position from 0 to 1.
     * @returns {string}
     */
    static #transform(position) {
        return `scaleX(${position})`
    }
}
