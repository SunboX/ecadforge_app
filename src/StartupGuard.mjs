/**
 * Recovers a page whose start failed because a file did not arrive. The page
 * looks complete in that case, but none of its buttons work.
 *
 * Loaded as a classic script before every other file. A build writes it into
 * the page, so it cannot get lost together with the files it watches.
 */
class StartupGuard {
    static #storageKey = 'ecadforge.startupRetry'
    static #retryDelayMs = 1000
    static #message =
        'ECAD Forge did not load completely. Check your connection and reload the page.'
    #document
    #window
    #hasFailed = false

    /**
     * Watches the files marked with `data-startup` until the page has loaded.
     * @param {Document} documentRef Page document.
     * @param {Window} windowRef Browser window.
     */
    constructor(documentRef, windowRef) {
        this.#document = documentRef
        this.#window = windowRef
        const onError = (event) => {
            if (event.target?.matches?.('[data-startup]')) this.#recover()
        }
        // Errors of files do not bubble, they are only seen on their way down.
        const options = { capture: true }
        documentRef.addEventListener('error', onError, options)
        windowRef.addEventListener(
            'load',
            () => {
                documentRef.removeEventListener('error', onError, options)
                if (!this.#hasFailed) this.#storeRetry(false)
            },
            { once: true }
        )
    }

    /**
     * Loads the page again once. Shows a message when that did not help.
     * @returns {void}
     */
    #recover() {
        if (this.#hasFailed) return
        this.#hasFailed = true

        // Without a connection a reload would replace the page by an error.
        const canRetry =
            this.#window.navigator?.onLine !== false && !this.#wasRetried()
        if (canRetry && this.#storeRetry(true)) {
            this.#window.setTimeout(
                () => this.#reload(),
                StartupGuard.#retryDelayMs
            )
        } else if (this.#document.readyState === 'loading') {
            this.#document.addEventListener(
                'DOMContentLoaded',
                () => this.#showMessage(),
                { once: true }
            )
        } else {
            this.#showMessage()
        }
    }

    /**
     * Shows the message in the box that the app uses for its own messages.
     * @returns {void}
     */
    #showMessage() {
        const box = this.#document.getElementById('viewerStatus')
        const text = this.#document.getElementById('viewerStatusMessage')
        if (!box || !text) return

        const button = this.#document.createElement('button')
        button.type = 'button'
        button.className = 'viewer-status__reload'
        button.textContent = 'Reload'
        button.addEventListener('click', () => this.#reload())
        box.setAttribute('data-status', 'error')
        text.textContent = StartupGuard.#message
        box.append(button)
    }

    /**
     * Loads the page again.
     * @returns {void}
     */
    #reload() {
        this.#window.location.reload()
    }

    /**
     * Returns whether this tab already loaded the page again.
     * @returns {boolean}
     */
    #wasRetried() {
        try {
            return Boolean(
                this.#window.sessionStorage.getItem(StartupGuard.#storageKey)
            )
        } catch (_error) {
            return false
        }
    }

    /**
     * Notes for the next load whether the page was loaded again.
     * @param {boolean} isRetry
     * @returns {boolean} Whether the note is kept. Without it, the page could reload forever.
     */
    #storeRetry(isRetry) {
        try {
            const storage = this.#window.sessionStorage
            if (isRetry) storage.setItem(StartupGuard.#storageKey, '1')
            else storage.removeItem(StartupGuard.#storageKey)
            return true
        } catch (_error) {
            return false
        }
    }
}

new StartupGuard(document, window)
