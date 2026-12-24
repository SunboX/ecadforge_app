/** Pause after a board opened, which leaves its first moments to it. */
const PAUSE = 1500

/** Longest wait for an idle moment after that pause, in milliseconds. */
const IDLE_LIMIT = 10000

/**
 * Loads the 3D view ahead while somebody looks at a board, so that it opens
 * without waiting for its modules and workers.
 *
 * Many browsers remember a module that could not be loaded, and the 3D view
 * would then stay closed until the page is loaded anew. So nothing is loaded
 * ahead before the server has answered.
 */
export class Scene3dPreloadScheduler {
    /** @type {(() => Promise<void>) | null} */
    #preload

    /** @type {Window | typeof globalThis} */
    #window

    /** @type {string} */
    #probeUrl

    /** @type {boolean} */
    #isScheduled = false

    /** @type {boolean} */
    #isLoaded = false

    /**
     * @param {(() => Promise<void>) | undefined} preload Loads the 3D view ahead. Without it nothing is scheduled.
     * @param {string} probeUrl File beside the modules of the app that tells whether they can be loaded.
     * @param {Window | typeof globalThis} [windowObject] Page with the timers.
     */
    constructor(preload, probeUrl, windowObject = globalThis) {
        this.#preload = typeof preload === 'function' ? preload : null
        this.#probeUrl = probeUrl
        this.#window = windowObject
    }

    /**
     * Plans the loading once for the page. Users who save data get the 3D
     * view when they open it.
     * @returns {void}
     */
    schedule() {
        if (this.#isScheduled || !this.#isWanted()) return
        this.#isScheduled = true
        const timer = this.#window.setTimeout(() => this.#whenIdle(), PAUSE)
        // Outside of a page the timer must not keep the process alive.
        timer?.unref?.()
    }

    /**
     * Tells whether somebody who is about to open the 3D view may load it
     * already. That one does not wait for an idle moment.
     * @returns {Promise<boolean>}
     */
    async mayLoad() {
        if (!this.#isWanted()) return false
        return this.#isLoaded || this.#hasConnection().catch(() => false)
    }

    /**
     * Tells whether the 3D view is loaded ahead at all.
     * @returns {boolean}
     */
    #isWanted() {
        return Boolean(
            this.#preload && !this.#window.navigator?.connection?.saveData
        )
    }

    /**
     * Waits for a moment without work where the browser can tell.
     * @returns {void}
     */
    #whenIdle() {
        if (typeof this.#window.requestIdleCallback !== 'function') {
            this.#run()
            return
        }
        this.#window.requestIdleCallback(() => this.#run(), {
            timeout: IDLE_LIMIT
        })
    }

    /**
     * Loads the 3D view ahead. After a failure, for example without a
     * connection, the view loads when it opens, and the next board tries
     * again.
     * @returns {Promise<void>}
     */
    async #run() {
        try {
            if (await this.#hasConnection()) {
                await this.#preload()
                this.#isLoaded = true
            }
        } catch {
            // The next board tries again.
        }
        this.#isScheduled = this.#isLoaded
    }

    /**
     * Asks the server for the head of one file.
     * @returns {Promise<boolean>} Whether it answers, or whether there is none to ask.
     */
    async #hasConnection() {
        if (this.#window.navigator?.onLine === false) return false
        if (!/^https?:/.test(this.#probeUrl)) return true

        const response = await this.#window.fetch(this.#probeUrl, {
            method: 'HEAD',
            cache: 'no-store'
        })
        return response.ok
    }
}
