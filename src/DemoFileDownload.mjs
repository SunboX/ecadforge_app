/**
 * Reads one bundled project file. A complete response uses a single GET.
 * Only identity bytes with a strong validator can be joined across requests.
 */
export class DemoFileDownload {
    #bytes
    #received = 0
    #etag

    /**
     * @param {typeof fetch} fetcher Browser fetch function.
     * @param {string} url Bundled asset.
     * @param {{signal?: AbortSignal, httpError?: (status: number) => Error}} [options] Cancellation and localized HTTP errors.
     * @returns {Promise<ArrayBuffer|null>} Complete file, or null on cancellation.
     */
    static async read(fetcher, url, { signal, httpError } = {}) {
        const file = new DemoFileDownload()
        let stalled = 0
        // Bound both repeated failures and a server sending tiny fragments.
        for (let attempt = 1; ; attempt++) {
            if (signal?.aborted) return null
            const offset = file.#received
            let response
            try {
                response = await fetcher(url, { signal, ...file.#range() })
                if (signal?.aborted) return null
                if (response?.ok) {
                    const bytes = await file.#readBody(response)
                    return signal?.aborted ? null : bytes
                }
                const status = response?.status
                if (status === 408 || status >= 500) {
                    await response.body?.cancel()
                    throw httpError?.(status) || new Error('HTTP ' + status)
                }
            } catch (error) {
                if (signal?.aborted) return null
                if (error?.name === 'AbortError' || error instanceof RangeError)
                    throw error
                // A reset after the final byte cannot be resumed with a range.
                if (file.#received === file.#bytes?.length) file.#received = 0
                if (file.#received > offset) stalled = 0
                else stalled++
                if (
                    attempt >= 12 ||
                    stalled > 3 ||
                    globalThis.navigator?.onLine === false
                )
                    throw error
                await new Promise((resolve) =>
                    setTimeout(resolve, 250 * Math.max(1, stalled))
                )
                continue
            }
            const status = response?.status || 0
            throw httpError?.(status) || new Error('HTTP ' + status)
        }
    }

    /**
     * @returns {RequestInit} Resume only after a partial read.
     */
    #range() {
        if (!this.#received) return {}
        return {
            headers: {
                Range: 'bytes=' + this.#received + '-',
                'If-Range': this.#etag
            }
        }
    }

    /**
     * @param {Response} response Full file or remaining bytes.
     * @returns {Promise<ArrayBuffer>} Entire file in its original byte order.
     */
    async #readBody(response) {
        const headers = response.headers
        const etag = headers?.get('etag')
        const encoding = headers?.get('content-encoding')
        const identity = !encoding || encoding === 'identity'
        if (response.status === 206) {
            const size = this.#bytes?.length
            const range =
                'bytes ' + this.#received + '-' + (size - 1) + '/' + size
            if (
                !this.#received ||
                !identity ||
                etag !== this.#etag ||
                headers?.get('content-range') !== range
            ) {
                throw new RangeError('Unexpected byte range for bundled file')
            }
        } else {
            // A server ignoring Range or seeing a new ETag returns a fresh file.
            this.#received = 0
            this.#bytes = null
            const size = Number(headers?.get('content-length'))
            if (
                !identity ||
                !Number.isSafeInteger(size) ||
                size <= 0 ||
                headers?.get('accept-ranges') !== 'bytes' ||
                !/^"[^"]*"$/.test(etag) ||
                !response.body?.getReader
            ) {
                return response.arrayBuffer()
            }
            this.#etag = etag
            this.#bytes = new Uint8Array(size)
        }

        const reader = response.body.getReader()
        try {
            for (;;) {
                const { done, value } = await reader.read()
                if (done) break
                this.#bytes.set(value, this.#received)
                this.#received += value.byteLength
            }
        } finally {
            reader.releaseLock()
        }
        if (this.#received !== this.#bytes.length)
            throw new Error('Incomplete bundled file')
        return this.#bytes.buffer
    }
}
