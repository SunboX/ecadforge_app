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
    static #cacheTimeoutMs = 25000
    static #parallel = 3
    static #backoff = [300, 900, 1800]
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
        let startup
        documentRef.addEventListener(
            'DOMContentLoaded',
            () => {
                const scripts = documentRef.querySelectorAll(
                    'script[data-startup][data-src]'
                )
                if (!scripts.length || this.#hasFailed) return
                startup = this.#start([...scripts]).catch(() => this.#recover())
            },
            { once: true }
        )
        windowRef.addEventListener(
            'load',
            async () => {
                // Fetching the graph does not delay the window's load event.
                if (startup) await startup
                documentRef.removeEventListener('error', onError, options)
                if (!this.#hasFailed) this.#storeRetry(false)
            },
            { once: true }
        )
    }

    /**
     * Read each immutable URL before the browser adds it to its module map.
     * A failed native import would stay failed for this document. The HTTP
     * cache can share successful downloads with modules and parser workers.
     * @param {HTMLScriptElement[]} scripts Deferred entry points in document order.
     * @returns {Promise<void>}
     */
    async #start(scripts) {
        const modules = this.#startupModules()
        const entries = scripts.map((script) => script.dataset.src)
        if (!entries.every((url) => modules.includes(url))) {
            throw new Error('Missing startup entry')
        }
        // The build lists the first entry's entire dependency graph first.
        const early =
            scripts[0].dataset.early !== undefined ? entries.shift() : undefined
        await this.#download(modules, early)
        for (const url of entries) {
            if (this.#hasFailed) return
            await this.#runModule(url)
        }
    }

    /**
     * Refill each slot as soon as its body arrives. If a connection breaks,
     * let the other active transfers settle before retrying in list order.
     * @param {string[]} modules Release files in the build's startup list.
     * @param {string} [early] First entry allowed to run once its prefix is cached.
     * @returns {Promise<void>}
     */
    async #download(modules, early) {
        const last = modules.indexOf(early)
        let pending = last + 1
        /** @param {number} index Completed body, possibly out of order. */
        const ready = (index) => {
            if (index <= last && --pending === 0 && !this.#hasFailed) {
                return this.#runModule(early)
            }
        }
        let next = 0
        const interrupted = []
        /** @returns {Promise<void>} One slot in the bounded download queue. */
        const download = async () => {
            while (
                !this.#hasFailed &&
                !interrupted.length &&
                next < modules.length
            ) {
                const index = next++
                if (await this.#read(modules[index])) await ready(index)
                else interrupted.push(index)
            }
        }
        await Promise.all(
            Array.from({ length: StartupGuard.#parallel }, download)
        )
        if (!interrupted.length) return

        // Stay serial for the remainder of this start, even after recovery.
        for (const index of interrupted.sort((a, b) => a - b)) {
            if (this.#hasFailed) return
            await this.#retryTransfer(modules[index])
            await ready(index)
        }
        while (!this.#hasFailed && next < modules.length) {
            const url = modules[next++]
            if (!(await this.#read(url))) await this.#retryTransfer(url)
            await ready(next - 1)
        }
    }

    /**
     * A 200 response can still be cut short after the headers.
     * @param {string} url Release asset.
     * @returns {Promise<boolean>} False only for a retryable transfer failure.
     */
    async #read(url) {
        const controller = new this.#window.AbortController()
        const timer = this.#window.setTimeout(
            () => controller.abort(),
            StartupGuard.#cacheTimeoutMs
        )
        let response
        try {
            response = await this.#fetch(url, controller.signal)
            if (response.ok) {
                await response.arrayBuffer()
                return true
            }
            controller.abort()
        } catch (_error) {
            return false
        } finally {
            this.#window.clearTimeout(timer)
        }
        if (response.status === 408 || response.status >= 500) return false
        // A missing release requires a fresh page with the current addresses.
        throw new Error('Cannot load ' + url + ' (' + response.status + ')')
    }

    /**
     * Retry only the interrupted response. Leave permanent failures to the
     * same visible error and manual reload control as the rest of the page.
     * @param {string} url Release asset.
     * @returns {Promise<void>}
     */
    async #retryTransfer(url) {
        for (const delay of StartupGuard.#backoff) {
            if (this.#hasFailed || this.#window.navigator?.onLine === false)
                break
            await new Promise((resolve) =>
                this.#window.setTimeout(resolve, delay)
            )
            if (await this.#read(url)) return
        }
        this.#recover(false)
    }

    /**
     * Keep native module execution, including import.meta.url and the version
     * query used to locate workers. Each entry runs once in document order.
     * @param {string} url Versioned entry.
     * @returns {Promise<void>}
     */
    #runModule(url) {
        return new Promise((resolve, reject) => {
            const script = this.#document.createElement('script')
            script.type = 'module'
            script.src = url
            script.onload = () => resolve()
            script.onerror = reject
            this.#document.head.append(script)
        })
    }

    /**
     * Loads the page again once. Shows a message when that did not help.
     * @param {boolean} allowReload False when transfer retries are exhausted.
     * @returns {void}
     */
    #recover(allowReload = true) {
        if (this.#hasFailed) return
        this.#hasFailed = true

        // Without a connection a reload would replace the page by an error.
        const canRetry =
            allowReload &&
            this.#window.navigator?.onLine !== false &&
            !this.#wasRetried()
        if (canRetry && this.#storeRetry(true)) {
            this.#window.setTimeout(
                () => this.#retry(),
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
     * @param {string} url Immutable module in this release.
     * @param {AbortSignal} signal Deadline covering headers and body.
     * @returns {Promise<Response>}
     */
    #fetch(url, signal) {
        return this.#window.fetch(url, {
            signal,
            mode: 'same-origin',
            redirect: 'error',
            cache: 'force-cache'
        })
    }

    /**
     * Reads the build's list of startup modules. Local pages have none.
     * @returns {string[]} Root-relative release URLs without traversal segments.
     */
    #startupModules() {
        const list = this.#document.querySelector(
            'script[data-startup-modules][type="application/json"]'
        )
        if (!list) return []
        try {
            const paths = JSON.parse(list.textContent)
            if (!Array.isArray(paths)) return []
            const modulePath =
                /^\/releases\/\d+\.\d+\.\d+-[a-f0-9]{12}\/(?:[\w@-][\w.-]*\/)*[\w.-]+\.m?js(?:\?v=[\w.-]+)?$/
            return paths.filter(
                (path) => typeof path === 'string' && modulePath.test(path)
            )
        } catch {
            return []
        }
    }

    /**
     * Read one response at a time so the reload can use the HTTP cache
     * instead of repeating the same burst of requests to the shared host.
     * @returns {Promise<void>}
     */
    async #retry() {
        const modules = this.#startupModules()
        const browser = this.#window
        if (!modules.length || !browser.AbortController || !browser.fetch) {
            return this.#reload()
        }

        const controller = new browser.AbortController()
        const timer = browser.setTimeout(() => {
            controller.abort()
            this.#reload()
        }, StartupGuard.#cacheTimeoutMs)
        for (const url of modules) {
            try {
                const response = await this.#fetch(url, controller.signal)
                await response.arrayBuffer()
            } catch {
                // The reload will ask for any files that still did not arrive.
            }
            if (controller.signal.aborted) return
        }
        browser.clearTimeout(timer)
        this.#reload()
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
