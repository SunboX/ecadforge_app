import { setTimeout as sleep } from 'node:timers/promises'

/**
 * Asks the public site which release it serves.
 */
export class ReleaseSiteProbe {
    #siteUrl
    #attempts
    #retryDelay

    /**
     * @param {{ siteUrl: string, attempts?: number, retryDelay?: number }} options
     */
    constructor(options) {
        this.#siteUrl = options.siteUrl
        this.#attempts = options.attempts ?? 5
        this.#retryDelay = options.retryDelay ?? 2000
    }

    /**
     * Verifies that the web server delivers an uploaded release file unchanged.
     * @param {string} publicPath
     * @param {string} expected
     * @returns {Promise<void>}
     */
    async assertFile(publicPath, expected) {
        await this.#retry(async () => {
            const response = await this.#request(publicPath)
            if (!response.ok || (await response.text()) !== expected) {
                throw new Error(
                    publicPath +
                        ' is not served as uploaded: ' +
                        response.status
                )
            }
        })
    }

    /**
     * Verifies that the public pages belong to one release. The start page is
     * asked with HEAD, because the server counts its GET deliveries.
     * @param {{ releaseId: string | null, version: string }} release A null id stands for the layout without release directories.
     * @returns {Promise<void>}
     */
    async assertActive({ releaseId, version }) {
        await this.#retry(async () => {
            for (const [publicPath, method] of [
                ['/', 'HEAD'],
                ['/privacy.html', 'GET'],
                ['/privacy', 'GET']
            ]) {
                const response = await this.#request(publicPath, method)
                const served = response.headers.get('x-app-release')
                if (!response.ok || served !== releaseId) {
                    throw new Error(
                        `${publicPath} answers ${response.status} for release ${served}, expected ${releaseId}`
                    )
                }
                const page = method === 'GET' ? await response.text() : ''
                if (page && releaseId && !page.includes(`/${releaseId}/`)) {
                    throw new Error(publicPath + ' is not from ' + releaseId)
                }
            }
            const metadata = await this.#request('/api/app-meta')
            const served = metadata.ok ? (await metadata.json()).version : ''
            if (served !== version) {
                throw new Error(
                    `/api/app-meta answers ${metadata.status} with version "${served}", expected "${version}"`
                )
            }
        })
    }

    /**
     * Requests one public path past every cache.
     * @param {string} publicPath
     * @param {string} [method]
     * @returns {Promise<Response>}
     */
    #request(publicPath, method = 'GET') {
        const url = new URL(publicPath, this.#siteUrl)
        url.searchParams.set('deploy-check', String(Date.now()))
        return fetch(url, {
            method,
            cache: 'no-store',
            headers: { DNT: '1' },
            signal: AbortSignal.timeout(20000)
        })
    }

    /**
     * Repeats a check until it passes or the attempts are used up.
     * @param {() => Promise<void>} check
     * @returns {Promise<void>}
     */
    async #retry(check) {
        for (let attempt = 1; ; attempt += 1) {
            try {
                return await check()
            } catch (error) {
                if (attempt >= this.#attempts) throw error
                await sleep(this.#retryDelay)
            }
        }
    }
}
