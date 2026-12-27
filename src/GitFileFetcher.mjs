import { GitSourceError } from './GitSourceError.mjs'
import { GitSourceUrlResolver } from './GitSourceUrlResolver.mjs'

/**
 * Fetches the files of hosted Git repositories. Git LFS keeps large files
 * outside of the repository and leaves a short pointer in their place, which
 * the hosts serve as if it was the file. The fetcher follows such pointers.
 */
export class GitFileFetcher {
    /**
     * Longest pointer that the Git LFS specification allows, in bytes.
     * @type {number}
     */
    static #MAX_POINTER_BYTES = 1024

    /**
     * First line of a pointer, with the two names of the specification.
     * @type {RegExp}
     */
    static #POINTER_VERSION =
        /^version https:\/\/(?:git-lfs|hawser)\.github\.com\/spec\/v1\r?\n/u

    /** @type {((url: string) => Promise<Response>) | undefined} */
    #fetcher

    /**
     * @param {((url: string) => Promise<Response>) | undefined} fetcher Fetch dependency, undefined where the runtime has none.
     */
    constructor(fetcher) {
        this.#fetcher = fetcher
    }

    /**
     * Fetches one file with user-facing error buckets. A Git LFS pointer is
     * replaced by the content that it stands for. When the host does not
     * deliver this content, the pointer is returned, so that the parser can
     * name the reason.
     * @param {string} rawUrl Hosted Git raw URL.
     * @param {boolean} [restrictRedirects] Keep project downloads within the selected host.
     * @returns {Promise<ArrayBuffer>} File content.
     * @throws {GitSourceError} When the file itself cannot be fetched.
     */
    async fetchArrayBuffer(rawUrl, restrictRedirects = false) {
        const provider = GitFileFetcher.#resolveProviderLabel(rawUrl)
        if (typeof this.#fetcher !== 'function') {
            throw new GitSourceError('unavailable', { provider })
        }

        const buffer = await this.#request(
            GitSourceUrlResolver.resolveFetchUrl(rawUrl),
            provider,
            restrictRedirects
        )
        const storedSize = GitFileFetcher.#readPointerSize(buffer)
        const storedUrl =
            storedSize === null
                ? ''
                : GitSourceUrlResolver.resolveLfsFetchUrl(rawUrl)
        if (!storedUrl) {
            return buffer
        }

        try {
            const stored = await this.#request(
                storedUrl,
                provider,
                restrictRedirects
            )
            // A host without the content may answer with the pointer again or
            // with a notice. Only the content has the size that it states.
            return stored.byteLength === storedSize ? stored : buffer
        } catch (_error) {
            return buffer
        }
    }

    /**
     * Requests one address and reads its body.
     * @param {string} url Address to fetch.
     * @param {string} provider Git host display label.
     * @param {boolean} restrictRedirects Reject redirects for project companions.
     * @returns {Promise<ArrayBuffer>} Response body.
     * @throws {GitSourceError} When the request is blocked or answered with an error.
     */
    async #request(url, provider, restrictRedirects) {
        let response
        try {
            response = await this.#fetcher(
                url,
                restrictRedirects ? { redirect: 'error' } : undefined
            )
        } catch (_error) {
            throw new GitSourceError('fileBlocked', { provider })
        }

        if (!response || !response.ok) {
            throw new GitSourceError('fileHttp', {
                provider,
                status: response?.status || 0
            })
        }

        return response.arrayBuffer()
    }

    /**
     * Reads the size of the content that a Git LFS pointer stands for.
     * @param {ArrayBuffer} buffer File content.
     * @returns {number | null} Size in bytes, or null when the file is no pointer.
     */
    static #readPointerSize(buffer) {
        if (buffer.byteLength > GitFileFetcher.#MAX_POINTER_BYTES) {
            return null
        }

        const text = new TextDecoder().decode(buffer)
        const size = /^size (0|[1-9][0-9]*)\r?$/mu.exec(text)
        return GitFileFetcher.#POINTER_VERSION.test(text) &&
            /^oid sha256:[0-9a-f]{64}\r?$/mu.test(text) &&
            size
            ? Number(size[1])
            : null
    }

    /**
     * Resolves the display label for one raw source URL.
     * @param {string} rawUrl Raw source URL.
     * @returns {string} Git host display label.
     */
    static #resolveProviderLabel(rawUrl) {
        try {
            return new URL(rawUrl).hostname === 'gitlab.com'
                ? 'GitLab'
                : 'GitHub'
        } catch (_error) {
            return 'Git'
        }
    }
}
