/** Milliseconds between two pictures of the page. */
const FRAME = 10

/**
 * The progress indicator of a page whose clock a test moves on. While the page
 * is busy, neither pictures nor timers come, and only the courses that it has
 * given to the browser go on.
 */
export class FakeLoadBar {
    /** Time in milliseconds. */
    now = 1000

    /** @type {Set<string>} Attributes of the indicator without a value. */
    attributes = new Set()

    label = {}
    count = {}
    detail = {}
    /** Native element, which has the value 0 while it has none of its own. */
    progress = {
        isIndeterminate: true,
        removeAttribute: () => {
            this.progress.isIndeterminate = true
        },
        /** @returns {number} Share from 0 to 1. */
        get value() {
            return this.isIndeterminate ? 0 : this.share
        },
        /** @param {number} share Share from 0 to 1. */
        set value(share) {
            this.isIndeterminate = false
            this.share = share
        }
    }

    /** @type {{ frames: { offset: number, transform: string }[], duration: number, fill: string, startTime: number | null, isCanceled: boolean }[]} Courses of the filled part. */
    courses = []

    #frames = new Map()
    #timers = new Map()
    #lastId = 0

    /**
     * Prepares the indicator.
     * @param {object} [content] Element that holds the view.
     */
    constructor(content = { querySelector: () => null }) {
        const parts = {
            '[data-load-label]': this.label,
            '[data-load-count]': this.count,
            '[data-load-detail]': this.detail,
            '[data-load-fill]': this.#fill(),
            progress: this.progress
        }
        this.node = {
            hidden: true,
            isConnected: true,
            parentElement: FakeLoadBar.host(),
            ownerDocument: {
                defaultView: this.#window(),
                getElementById: () => content
            },
            querySelector: (selector) => parts[selector],
            toggleAttribute: (name, isSet) => {
                if (isSet) this.attributes.add(name)
                else this.attributes.delete(name)
            }
        }
    }

    /**
     * Creates an element that takes the indicator in.
     * @param {object} [members] Other members.
     * @returns {{ appendChild: (child: object) => void }}
     */
    static host(members = {}) {
        return {
            ...members,
            appendChild(child) {
                child.parentElement = this
            }
        }
    }

    /**
     * Returns which part of the bar is filled now, as the browser shows it.
     * @returns {number} Share from 0 to 1.
     */
    get position() {
        const course = this.courses.findLast(({ isCanceled }) => !isCanceled)
        if (!course) return FakeLoadBar.#scale(this.fill.style.transform)

        const share = Math.min(
            1,
            Math.max(0, (this.now - course.startTime) / course.duration)
        )
        const index = Math.max(
            1,
            course.frames.findIndex(({ offset }) => offset >= share)
        )
        const [from, to] = course.frames.slice(index - 1, index + 1)
        const start = FakeLoadBar.#scale(from.transform)
        const way = FakeLoadBar.#scale(to.transform) - start

        return start + (way * (share - from.offset)) / (to.offset - from.offset)
    }

    /**
     * Lets the page draw as long as time passes.
     * @param {number} milliseconds Duration.
     * @returns {void}
     */
    pass(milliseconds) {
        const end = this.now + milliseconds
        do {
            this.#run(this.#timers, ({ time }) => time <= this.now)
            this.#run(this.#frames, () => true)
            this.now = Math.min(end, this.now + FRAME)
        } while (this.now < end)
    }

    /**
     * Lets time pass while the page works and can neither draw nor listen.
     * @param {number} milliseconds Duration.
     * @returns {void}
     */
    block(milliseconds) {
        this.now += milliseconds
    }

    /**
     * Creates the filled part, which records its courses.
     * @returns {object}
     */
    #fill() {
        this.fill = {
            style: { transform: 'scaleX(0)' },
            animate: (frames, options) => {
                const course = {
                    frames,
                    ...options,
                    startTime: null,
                    isCanceled: false,
                    cancel: () => (course.isCanceled = true)
                }
                this.courses.push(course)

                return course
            }
        }

        return this.fill
    }

    /**
     * Creates the window with its pictures and timers.
     * @returns {object}
     */
    #window() {
        return {
            matchMedia: () => ({ matches: false }),
            requestAnimationFrame: (callback) =>
                this.#keep(this.#frames, { callback }),
            setTimeout: (callback, delay) =>
                this.#keep(this.#timers, { callback, time: this.now + delay })
        }
    }

    /**
     * Keeps a callback for later.
     * @param {Map<number, object>} list Waiting callbacks.
     * @param {object} entry Callback.
     * @returns {number} Its number.
     */
    #keep(list, entry) {
        list.set(++this.#lastId, entry)

        return this.#lastId
    }

    /**
     * Runs the callbacks whose time has come.
     * @param {Map<number, object>} list Waiting callbacks.
     * @param {(entry: object) => boolean} isDue Tells which ones.
     * @returns {void}
     */
    #run(list, isDue) {
        for (const [id, entry] of [...list]) {
            if (!isDue(entry)) continue
            list.delete(id)
            entry.callback()
        }
    }

    /**
     * Reads the width of the filled part.
     * @param {string} transform Transformation.
     * @returns {number}
     */
    static #scale(transform) {
        return Number(/^scaleX\((.+)\)$/u.exec(transform)[1])
    }
}
