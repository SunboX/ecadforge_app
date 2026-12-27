import { GitHubSourceLoader } from './GitHubSourceLoader.mjs'
import { StartupSourceResolver } from './StartupSourceResolver.mjs'

/** One document's in-flight GitHub project, shared by the two startup entries. */
export class GitProjectStartup {
    /** @type {{ href: string, request: Promise<object> } | null} */
    static #pending = null

    /**
     * Start only the public GitHub source selected by the normal deep link.
     * The loader owns validation, project discovery and deferred companions.
     * @param {string} href Page URL.
     * @param {GitHubSourceLoader} [loader] Hosted project loader.
     */
    static prepare(href, loader = new GitHubSourceLoader()) {
        if (this.#pending) return
        const source = StartupSourceResolver.resolve(href)
        if (source?.type === 'url') {
            let url
            try {
                url = new URL(source.url)
            } catch {
                return
            }
            if (
                url.protocol !== 'https:' ||
                ![
                    'https://github.com',
                    'https://raw.githubusercontent.com'
                ].includes(url.origin) ||
                url.username ||
                url.password ||
                (url.hostname === 'raw.githubusercontent.com' && url.search)
            )
                return
        } else if (source?.type !== 'github') {
            return
        }
        const request = this.load(source, loader)
        // The controller may attach after a very fast HTTP or validation error.
        // Leave the original promise intact so it sees the same error.
        void request.catch(() => {})
        this.#pending = { href, request }
    }

    /**
     * Never keep transferred buffers for a later open or a changed deep link.
     * @param {string} href Current page URL.
     * @returns {Promise<object> | null} The matching project at most once.
     */
    static take(href) {
        const pending = this.#pending
        this.#pending = null
        return pending && pending.href === href ? pending.request : null
    }

    /**
     * @param {object} source Resolved startup source.
     * @returns {{preferredDocument: string, preferredView: string}} Load priority.
     */
    static options(source) {
        return {
            preferredDocument: String(source.document || ''),
            preferredView: String(source.view || '')
        }
    }

    /**
     * Load the same project whether startup ran early or the controller starts it.
     * @param {object} source Resolved startup source.
     * @param {object} loader Git source loader.
     * @param {object} [options] Drawing priority.
     * @returns {Promise<object>} Hosted project including its original share URL.
     */
    static async load(source, loader, options = this.options(source)) {
        if (source.type === 'github') {
            return loader.loadGitHubPath(
                String(source.path || ''),
                String(source.ref || 'main'),
                options
            )
        }
        const url = String(source.url || '')
        return Object.assign(await loader.loadUrl(url, options), {
            shareUrl: url
        })
    }
}
