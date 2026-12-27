import { GitSourceUrlResolver } from './GitSourceUrlResolver.mjs'

/**
 * GitHub can compress raw Git blobs even when its raw file host sends the
 * entire STEP file uncompressed. Keep metadata and quota local to one load.
 */
export class GitHubStepDownload {
    /** @type {typeof fetch} */
    #fetcher

    /** @type {Map<string, Promise<Map<string, object>>>} */
    #directories = new Map()

    /** @type {number} */
    #remaining = Infinity

    /** @param {typeof fetch} fetcher Browser fetch dependency. */
    constructor(fetcher) {
        this.#fetcher = fetcher
    }

    /**
     * Small files generally arrive compressed already. Git LFS pointers are
     * small too and must go through the ordinary file fetcher.
     * @param {string} rawUrl Original GitHub raw file address.
     * @param {object} [entry] Metadata from an existing model directory listing.
     * @returns {Promise<ArrayBuffer|null>} Exact model bytes or null for a raw download.
     */
    async tryDownload(rawUrl, entry) {
        if (!this.#remaining) return null
        try {
            const source = GitSourceUrlResolver.resolveGitHubModelSource(rawUrl)
            if (!source) return null
            const { directoryUrl, blobsUrl, path } = source
            if (!entry) {
                if (!this.#directories.has(directoryUrl)) {
                    this.#directories.set(
                        directoryUrl,
                        this.#list(directoryUrl)
                    )
                }
                entry = (await this.#directories.get(directoryUrl)).get(path)
            }
            if (
                entry?.type !== 'file' ||
                entry.path !== path ||
                !Number.isSafeInteger(entry.size) ||
                entry.size < 2 * 1024 * 1024 ||
                entry.size > 100_000_000 ||
                typeof entry.sha !== 'string' ||
                !/^[a-f0-9]{40}$/i.test(entry.sha)
            )
                return null

            const response = await this.#request(
                blobsUrl + entry.sha,
                'application/vnd.github.raw+json',
                30_000
            )
            if (
                !response ||
                /^(application\/json|text\/html)\b/i.test(
                    response.headers.get('content-type')
                )
            )
                return null
            const bytes = await response.arrayBuffer()
            return bytes.byteLength === entry.size ? bytes : null
        } catch {
            // A failed API lookup or interrupted body must leave raw access usable.
            return null
        }
    }

    /**
     * One shared request per directory, including concurrent model downloads.
     * @param {string} url GitHub Contents URL for the selected ref.
     * @returns {Promise<Map<string, object>>} Entries by exact repository path.
     */
    async #list(url) {
        const response = await this.#request(
            url,
            'application/vnd.github+json',
            4000
        )
        const entries = await response?.json()
        const files = new Map()
        if (Array.isArray(entries)) {
            for (const entry of entries) {
                if (entry?.type === 'file') files.set(entry.path, entry)
            }
        }
        return files
    }

    /**
     * Stop optional API requests as soon as the quota runs out. Reserve calls
     * before awaiting a response so parallel downloads share the last slot.
     * @param {string} url Public API address.
     * @param {string} accept GitHub response media type.
     * @param {number} timeout Maximum transfer time in milliseconds.
     * @returns {Promise<Response|null>} Successful response if available.
     */
    async #request(url, accept, timeout) {
        if (!this.#remaining) return null
        this.#remaining--
        const response = await this.#fetcher(url, {
            headers: { Accept: accept },
            credentials: 'omit',
            mode: 'cors',
            redirect: 'error',
            signal: AbortSignal.timeout(timeout)
        })
        if (response.status === 403 || response.status === 429) {
            this.#remaining = 0
            return null
        }
        const remaining = response.headers.get('x-ratelimit-remaining')
        if (/^\d+$/.test(remaining)) {
            this.#remaining = Math.min(this.#remaining, Number(remaining))
        }
        return response.status === 200 ? response : null
    }
}
