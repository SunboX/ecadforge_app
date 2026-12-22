import { AppRuntimeVersion } from './AppRuntimeVersion.mjs'

/** Time between two questions for the version the server offers. */
const CHECK_INTERVAL_MS = 15000

/**
 * Follows the version the server offers while the page is open. An idle page
 * loads itself again when a new version appears. A page with open files stays
 * as it is, because a reload would close files that only the visitor has, and
 * offers the new version instead.
 */
export class AppVersionWatcher {
    /** @type {string} */
    #loadedVersion

    /** @type {{ loadServerVersion: () => Promise<string>, getSnapshot: () => { parseStatus: string, documents: object[] }, showVersion: (version: string) => void, showRefreshing: () => void, showUpdate: (isAvailable: boolean) => void, getPageUrl: () => string, openPage: (url: string) => void }} */
    #options

    /** @type {boolean} */
    #isChecking = false

    /** @type {boolean} */
    #isReloading = false

    /** @type {string} */
    #serverVersion = ''

    /**
     * @param {string} loadedVersion Version of the loaded modules.
     * @param {{ loadServerVersion: () => Promise<string>, getSnapshot: () => { parseStatus: string, documents: object[] }, showVersion: (version: string) => void, showRefreshing: () => void, showUpdate: (isAvailable: boolean) => void, getPageUrl: () => string, openPage: (url: string) => void }} options Access to the server, the app state, and the page.
     */
    constructor(loadedVersion, options) {
        this.#loadedVersion = loadedVersion
        this.#options = options
    }

    /**
     * Asks for the version now, regularly, and when the visitor returns.
     * @param {Window} windowRef Browser window.
     * @param {Document} documentRef Browser document.
     * @returns {Promise<void>}
     */
    async start(windowRef, documentRef) {
        await this.check()

        windowRef.setInterval(() => this.check(), CHECK_INTERVAL_MS)
        windowRef.addEventListener('focus', () => this.check())
        documentRef.addEventListener('visibilitychange', () => {
            if (documentRef.visibilityState === 'visible') this.check()
        })
    }

    /**
     * Compares the loaded version with the one the server offers.
     * @returns {Promise<void>}
     */
    async check() {
        if (this.#isChecking || this.#isReloading) return

        this.#isChecking = true
        try {
            const serverVersion = await this.#options.loadServerVersion()
            this.#options.showVersion(
                AppRuntimeVersion.resolveDisplayVersion(
                    this.#loadedVersion,
                    serverVersion
                )
            )
            // An unanswered question says nothing about an earlier offer.
            if (!serverVersion) return

            this.#serverVersion = serverVersion
            const isStale = AppRuntimeVersion.shouldReloadForStaleModules(
                this.#loadedVersion,
                serverVersion,
                this.#options.getPageUrl()
            )
            if (isStale && !this.#hasOpenFiles()) {
                this.reload()
                return
            }
            this.#options.showUpdate(isStale)
        } catch (_error) {
            this.#options.showVersion(
                AppRuntimeVersion.resolveDisplayVersion(this.#loadedVersion, '')
            )
        } finally {
            this.#isChecking = false
        }
    }

    /**
     * Loads the page again with the version the server offers.
     * @returns {void}
     */
    reload() {
        this.#isReloading = true
        this.#options.showRefreshing()
        this.#options.openPage(
            AppRuntimeVersion.buildReloadUrl(
                this.#options.getPageUrl(),
                this.#serverVersion
            )
        )
    }

    /**
     * Returns whether files are open or being opened.
     * @returns {boolean}
     */
    #hasOpenFiles() {
        const { documents, parseStatus } = this.#options.getSnapshot()
        return documents.length > 0 || parseStatus === 'loading'
    }
}
