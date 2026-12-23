/**
 * Remembers the view the user chose last, so that a load can tell whether the
 * choice was made while it ran.
 */
export class AppControllerViewChoice {
    /** @type {{ viewName: string } | null} */
    #current = null

    /**
     * Records one choice of the user.
     * @param {string} viewName Chosen view.
     * @returns {void}
     */
    choose(viewName) {
        this.#current = { viewName: String(viewName || '') }
    }

    /**
     * Forgets the last choice.
     * @returns {void}
     */
    forget() {
        this.#current = null
    }

    /**
     * Starts to watch for choices. Each load watches on its own, because
     * several can run at the same time.
     * @returns {() => string} Reads the view chosen since, or an empty string.
     */
    watch() {
        const before = this.#current
        return () =>
            this.#current === before ? '' : this.#current?.viewName || ''
    }
}
