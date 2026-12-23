/** Pause after the last change that an address may wait for, in milliseconds. */
const REST_DELAY = 800

/**
 * Writes the address of the page. Browsers style the whole page anew after its
 * address was written, even if only a parameter differs. While a large board is
 * open, that takes up to a quarter of a second. So the address may follow a click
 * once the user pauses, turns to another window, or leaves the page.
 */
export class BrowserAddress {
    /** @type {WeakMap<object, { href: string, stop: () => void }>} */
    static #waiting = new WeakMap()

    /**
     * Returns the address of the page, or the one that is about to be written.
     * @param {{ history?: History, location?: Location }} [environment] Browser environment.
     * @returns {string}
     */
    static read(environment = globalThis) {
        return String(
            BrowserAddress.#waiting.get(environment?.history)?.href ||
                environment?.location?.href ||
                ''
        )
    }

    /**
     * Replaces the address in the current history entry.
     * @param {(href: string) => string} build Returns the new address for the current one.
     * @param {{ history?: History, location?: Location, setTimeout?: typeof setTimeout, clearTimeout?: typeof clearTimeout, addEventListener?: Function, removeEventListener?: Function }} [environment] Browser environment.
     * @param {{ canWait?: boolean }} [options] Whether the address may follow later.
     * @returns {void}
     */
    static replace(build, environment = globalThis, options = {}) {
        const history = environment?.history
        if (
            typeof history?.replaceState !== 'function' ||
            !environment.location?.href
        ) {
            return
        }

        const href = build(BrowserAddress.read(environment))
        BrowserAddress.#waiting.get(history)?.stop()
        if (href === environment.location.href) return

        if (options.canWait && typeof environment.setTimeout === 'function') {
            BrowserAddress.#wait(href, environment)
        } else {
            history.replaceState(history.state || null, '', href)
        }
    }

    /**
     * Writes an address after a pause.
     * @param {string} href New address.
     * @param {object} environment Browser environment.
     * @returns {void}
     */
    static #wait(href, environment) {
        const { history } = environment
        const write = () => {
            stop()
            history.replaceState(history.state || null, '', href)
        }
        const stop = () => {
            BrowserAddress.#waiting.delete(history)
            environment.clearTimeout?.(timer)
            environment.removeEventListener?.('blur', write)
            environment.removeEventListener?.('pagehide', write)
        }
        const timer = environment.setTimeout(write, REST_DELAY)
        timer?.unref?.()
        // The address bar takes the focus of the page.
        environment.addEventListener?.('blur', write)
        environment.addEventListener?.('pagehide', write)
        BrowserAddress.#waiting.set(history, { href, stop })
    }
}
