const repositoryApi =
    'https://gitlab.com/api/v4/projects/kicad%2Flibraries%2Fkicad-packages3D/repository/'
const pageSize = 100
const lastVrmlMajor = 9

/**
 * Fetches KiCad standard-library 3D models from known model path variables.
 */
export class EcadKicadModelLibraryClient {
    #baseUrl

    #fetcher

    #packageIndexBaseUrl

    #indexCache = new Map()

    #pendingModels = new Map()

    #packageIndexRef

    #requestTimeoutMs

    /**
     * @param {{ fetcher?: Function, baseUrl?: string, packageIndexBaseUrl?: string, packageIndexRef?: string, requestTimeoutMs?: number }} [options] Client options. Explicit base URLs refer to raw model and directory mirrors.
     */
    constructor(options = {}) {
        this.#fetcher =
            options.fetcher ||
            (typeof fetch === 'function' ? fetch.bind(globalThis) : null)
        this.#baseUrl = EcadKicadModelLibraryClient.#normalizeBaseUrl(
            options.baseUrl
        )
        this.#packageIndexBaseUrl =
            EcadKicadModelLibraryClient.#normalizeBaseUrl(
                options.packageIndexBaseUrl
            )
        this.#packageIndexRef = String(options.packageIndexRef || '')
        this.#requestTimeoutMs = Math.max(
            0,
            Number(options.requestTimeoutMs) || 5000
        )
    }

    /**
     * Tries the authored filename across official releases before substitutions.
     * @param {object} component PCB component.
     * @returns {Promise<object | null>}
     */
    async fetchComponentModel(component) {
        const path = EcadKicadModelLibraryClient.#resolveAssetPath(
            component?.modelPath
        )
        if (!path || !this.#fetcher) {
            return null
        }

        const { assetPath, major } = path
        const { refs, tagError } = await this.#libraryRefs(major, assetPath)
        const seen = new Set()
        const original = await this.#fetchCandidate(assetPath, refs, seen)
        if (original) {
            return { ...original, relativePath: component.modelPath.trim() }
        }
        // A failed tag query is not proof the authored file is unavailable.
        if (tagError) {
            throw tagError
        }

        for (const candidate of EcadKicadModelLibraryClient.#companionPaths(
            assetPath
        )) {
            const model = await this.#fetchCandidate(candidate, refs, seen)
            if (model) {
                return { ...model, relativePath: path.prefix + candidate }
            }
        }

        for (const ref of refs) {
            const candidates = await this.#indexedCandidateAssetPaths(
                assetPath,
                ref
            )
            for (const candidate of candidates) {
                const model = await this.#fetchCandidate(candidate, [ref], seen)
                if (model) {
                    return { ...model, relativePath: path.prefix + candidate }
                }
            }
        }
        return null
    }

    /**
     * Selects the latest stable tag matching the library variable, then master.
     * KiCad 10 removed VRML from the library, so old WRL references can still
     * need the last release series that carried both formats.
     * @param {number} major Authored KiCad major version.
     * @param {string} assetPath Requested library path.
     * @returns {Promise<{ refs: string[], tagError?: Error }>}
     */
    async #libraryRefs(major, assetPath) {
        if (this.#baseUrl || this.#packageIndexRef) {
            return { refs: [this.#packageIndexRef || 'master'] }
        }
        const majors = [major]
        if (major !== lastVrmlMajor && /\.(wrl|vrml)$/iu.test(assetPath)) {
            majors.push(lastVrmlMajor)
        }

        const refs = []
        let tagError
        for (const version of majors) {
            const url = new URL('tags', repositoryApi)
            url.searchParams.set('search', '^' + version + '.')
            try {
                const rows = await this.#fetchIndex(url, 'tags')
                const tag = rows
                    .map((row) => String(row?.name || ''))
                    .filter(
                        (name) =>
                            name.startsWith(version + '.') &&
                            /^\d+(?:\.\d+){2,}$/u.test(name)
                    )
                    .sort((a, b) =>
                        b.localeCompare(a, 'en', { numeric: true })
                    )[0]
                if (tag) {
                    refs.push(tag)
                }
            } catch (error) {
                tagError = error
            }
        }
        refs.push('master')
        return { refs, tagError }
    }

    /**
     * Tries each full URL at most once. Only an explicit miss permits fallback.
     * @param {string} candidatePath Package asset path.
     * @param {string[]} refs Library revisions.
     * @param {Set<string>} seen URLs already tried for this component.
     * @returns {Promise<object | null>}
     */
    async #fetchCandidate(candidatePath, refs, seen) {
        for (const ref of refs) {
            const sourceUrl = this.#modelUrl(candidatePath, ref)
            if (seen.has(sourceUrl)) {
                continue
            }
            seen.add(sourceUrl)
            const bytes = await this.#fetchModel(sourceUrl)
            if (bytes) {
                const name =
                    EcadKicadModelLibraryClient.#basename(candidatePath)
                return {
                    name,
                    format: /\.(wrl|vrml)$/iu.test(name) ? 'wrl' : 'step',
                    sourceUrl,
                    bytes
                }
            }
        }
        return null
    }

    /**
     * GitLab requires the entire repository-relative path as one URL segment.
     * @param {string} assetPath Validated package asset path.
     * @param {string} ref Library revision.
     * @returns {string}
     */
    #modelUrl(assetPath, ref) {
        if (this.#baseUrl) {
            return String(
                new URL(
                    EcadKicadModelLibraryClient.#encodePath(assetPath),
                    this.#baseUrl
                )
            )
        }

        const url = new URL(
            'files/' + encodeURIComponent(assetPath) + '/raw',
            repositoryApi
        )
        url.searchParams.set('ref', ref)
        return String(url)
    }

    /**
     * Shares in-flight requests without retaining model bytes across documents.
     * @param {string} url Raw model URL.
     * @returns {Promise<Uint8Array | null>}
     */
    async #fetchModel(url) {
        if (this.#pendingModels.has(url)) {
            return this.#pendingModels.get(url)
        }
        const request = this.#request(url, async (response) => {
            const bytes = new Uint8Array(await response.arrayBuffer())
            if (
                !bytes.length ||
                /^(?:text\/html|application\/json)\b/iu.test(
                    response.headers?.get('content-type') || ''
                )
            ) {
                throw new Error('Invalid KiCad model response')
            }
            return bytes
        })
        this.#pendingModels.set(url, request)
        try {
            return await request
        } finally {
            this.#pendingModels.delete(url)
        }
    }

    /**
     * Resolves close same-folder candidates from the package index.
     * @param {string} assetPath Original package asset path.
     * @param {string} ref Library revision.
     * @returns {Promise<string[]>}
     */
    async #indexedCandidateAssetPaths(assetPath, ref) {
        const folderPath = EcadKicadModelLibraryClient.#folderPath(assetPath)
        const fileName = EcadKicadModelLibraryClient.#basename(assetPath)
        if (
            !folderPath ||
            !fileName ||
            (this.#baseUrl && !this.#packageIndexBaseUrl)
        ) {
            return []
        }
        const url = this.#packageIndexBaseUrl
            ? new URL(
                  EcadKicadModelLibraryClient.#encodePath(folderPath),
                  this.#packageIndexBaseUrl
              )
            : new URL('tree', repositoryApi)
        if (!this.#packageIndexBaseUrl) {
            url.searchParams.set('path', folderPath)
        }
        url.searchParams.set('ref', ref)

        const rows = await this.#fetchIndex(
            url,
            this.#packageIndexBaseUrl ? 'mirror' : 'tree'
        )
        return rows
            .filter((row) => this.#packageIndexBaseUrl || row?.type === 'blob')
            .map((row) => String(row?.name || ''))
            .filter(
                (name) =>
                    EcadKicadModelLibraryClient.#validSegment(name) &&
                    /\.(step|stp|wrl|vrml)$/iu.test(name)
            )
            .map((name) => ({
                name,
                score: EcadKicadModelLibraryClient.#candidateScore(
                    fileName,
                    name
                )
            }))
            .filter((entry) => entry.score > 0)
            .sort(
                (left, right) =>
                    right.score - left.score ||
                    left.name.localeCompare(right.name)
            )
            .map((entry) => folderPath + '/' + entry.name)
    }

    /**
     * Caches complete page sets by endpoint, folder and revision.
     * @param {URL} url Index or tag query.
     * @param {'tags'|'tree'|'mirror'} kind Directory protocol.
     * @returns {Promise<object[]>}
     */
    async #fetchIndex(url, kind) {
        const key = String(url)
        if (this.#indexCache.has(key)) {
            return this.#indexCache.get(key)
        }
        const request = this.#readPages(url, kind)
        this.#indexCache.set(key, request)
        try {
            return await request
        } catch (error) {
            this.#indexCache.delete(key)
            throw error
        }
    }

    /**
     * Reads all GitLab pages before scoring. Never follow arbitrary Link URLs.
     * @param {URL} url Index or tag query.
     * @param {'tags'|'tree'|'mirror'} kind Directory protocol.
     * @returns {Promise<object[]>}
     */
    async #readPages(url, kind) {
        const rows = []
        for (let page = 1; page <= 50; page += 1) {
            if (kind !== 'mirror') {
                url.searchParams.set('per_page', String(pageSize))
                url.searchParams.set('page', String(page))
            }
            const result = await this.#request(
                String(url),
                async (response) => ({
                    items: await response.json(),
                    next: response.headers?.get('x-next-page')
                })
            )
            if (!result) {
                // A missing folder is routine. The tags endpoint must exist.
                if (kind === 'tags') {
                    throw new Error('KiCad library tags unavailable')
                }
                return rows
            }
            if (!Array.isArray(result.items)) {
                throw new Error('Invalid KiCad library index')
            }
            rows.push(...result.items)
            const hasNext =
                result.next == null
                    ? result.items.length === pageSize
                    : Boolean(result.next)
            if (kind === 'mirror' || !hasNext) {
                return rows
            }
        }
        throw new Error('KiCad library index pagination limit exceeded')
    }

    /**
     * Keeps the timeout active through response body consumption.
     * @param {string} url Library URL.
     * @param {Function} read Reads an OK response.
     * @returns {Promise<unknown>}
     */
    async #request(url, read) {
        const timeout = EcadKicadModelLibraryClient.#createTimeoutSignal(
            this.#requestTimeoutMs
        )
        try {
            const response = await this.#fetcher(url, {
                credentials: 'omit',
                signal: timeout.signal
            })
            if (response.status === 404) {
                return null
            }
            if (!response.ok) {
                throw new Error(
                    'KiCad library request failed: HTTP ' + response.status
                )
            }
            return await read(response)
        } finally {
            timeout.dispose()
        }
    }

    /**
     * Accepts standard KiCad library variables only. KISYS3DMOD predates v6.
     * @param {unknown} value Raw component model path.
     * @returns {{ major: number, prefix: string, assetPath: string } | null}
     */
    static #resolveAssetPath(value) {
        if (typeof value !== 'string') {
            return null
        }
        const normalized = value.replaceAll('\\', '/').trim()
        const match = normalized.match(
            /^(\$[({](?:KICAD(\d+)_3DMODEL_DIR|KISYS3DMOD)[)}]\/)(.+\.(?:step|stp|wrl|vrml))$/iu
        )
        if (!match || match[1].startsWith('$(') !== match[1].endsWith(')/')) {
            return null
        }
        const assetPath = match[3]
        const parts = assetPath.split('/')
        if (
            parts.length < 2 ||
            !parts.every(EcadKicadModelLibraryClient.#validSegment)
        ) {
            return null
        }
        return { major: Number(match[2] || 5), prefix: match[1], assetPath }
    }

    /**
     * Rejects traversal, control characters and encoded path separators.
     * @param {string} segment One directory or file name.
     * @returns {boolean}
     */
    static #validSegment(segment) {
        return (
            Boolean(segment) &&
            segment !== '.' &&
            segment !== '..' &&
            !/[\\/:<>\u0000-\u001f\u007f]|%(?:2e|2f|5c)/iu.test(segment)
        )
    }

    /**
     * Same-stem companions always precede the numeric similarity search.
     * @param {string} assetPath Requested package asset path.
     * @returns {string[]}
     */
    static #companionPaths(assetPath) {
        const stem =
            EcadKicadModelLibraryClient.#basenameWithoutExtension(assetPath)
        const formats = /\.(wrl|vrml)$/iu.test(assetPath)
            ? ['.wrl', '.step']
            : ['.step', '.wrl']
        return formats.map((extension) => stem + extension)
    }

    /**
     * Scores one indexed candidate against the missing model file.
     * @param {string} targetName Missing file name.
     * @param {string} candidateName Indexed file name.
     * @returns {number}
     */
    static #candidateScore(targetName, candidateName) {
        const targetStem =
            EcadKicadModelLibraryClient.#basenameWithoutExtension(targetName)
        const candidateStem =
            EcadKicadModelLibraryClient.#basenameWithoutExtension(candidateName)
        if (!targetStem || !candidateStem) {
            return 0
        }

        if (
            EcadKicadModelLibraryClient.#numericSignature(targetStem) !==
            EcadKicadModelLibraryClient.#numericSignature(candidateStem)
        ) {
            return 0
        }

        const distance = EcadKicadModelLibraryClient.#numberDistance(
            targetStem,
            candidateStem
        )
        const threshold =
            EcadKicadModelLibraryClient.#numberDistanceThreshold(targetStem)
        if (distance > threshold) {
            return 0
        }

        return (
            10000 -
            distance * 100 -
            EcadKicadModelLibraryClient.#formatRank(candidateName)
        )
    }

    /**
     * Resolves a numeric-insensitive file signature.
     * @param {string} value File stem.
     * @returns {string}
     */
    static #numericSignature(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/\d+(?:\.\d+)?/gu, '#')
    }

    /**
     * Computes numeric distance between two model names.
     * @param {string} targetStem Target file stem.
     * @param {string} candidateStem Candidate file stem.
     * @returns {number}
     */
    static #numberDistance(targetStem, candidateStem) {
        const targetNumbers = EcadKicadModelLibraryClient.#numbers(targetStem)
        const candidateNumbers =
            EcadKicadModelLibraryClient.#numbers(candidateStem)
        if (targetNumbers.length !== candidateNumbers.length) {
            return Number.POSITIVE_INFINITY
        }

        return targetNumbers.reduce(
            (sum, value, index) =>
                sum + Math.abs(value - candidateNumbers[index]),
            0
        )
    }

    /**
     * Resolves a conservative numeric match threshold.
     * @param {string} targetStem Target file stem.
     * @returns {number}
     */
    static #numberDistanceThreshold(targetStem) {
        return Math.max(
            0.25,
            EcadKicadModelLibraryClient.#numbers(targetStem).length * 0.15
        )
    }

    /**
     * Extracts decimal numbers from a model name.
     * @param {string} value Model name.
     * @returns {number[]}
     */
    static #numbers(value) {
        return Array.from(String(value || '').matchAll(/\d+(?:\.\d+)?/gu)).map(
            (match) => Number(match[0])
        )
    }

    /**
     * Ranks candidate formats for rendering.
     * @param {string} fileName File name.
     * @returns {number}
     */
    static #formatRank(fileName) {
        return /\.(step|stp)$/iu.test(String(fileName || '')) ? 0 : 1
    }

    /**
     * Resolves the folder portion of an asset path.
     * @param {string} assetPath Asset path.
     * @returns {string}
     */
    static #folderPath(assetPath) {
        return String(assetPath || '')
            .split('/')
            .slice(0, -1)
            .join('/')
    }

    /**
     * Resolves the basename of an asset path.
     * @param {string} assetPath Asset path.
     * @returns {string}
     */
    static #basename(assetPath) {
        return (
            String(assetPath || '')
                .split('/')
                .filter(Boolean)
                .at(-1) || ''
        )
    }

    /**
     * Resolves a basename without extension.
     * @param {string} fileName File name.
     * @returns {string}
     */
    static #basenameWithoutExtension(fileName) {
        return String(fileName || '').replace(/\.(step|stp|wrl|vrml)$/iu, '')
    }

    /**
     * Encodes a slash-separated path for URL composition.
     * @param {string} path Path.
     * @returns {string}
     */
    static #encodePath(path) {
        return String(path || '')
            .split('/')
            .filter(Boolean)
            .map((part) => encodeURIComponent(part))
            .join('/')
    }

    /**
     * Normalizes a base URL.
     * @param {string} baseUrl Base URL.
     * @returns {string}
     */
    static #normalizeBaseUrl(baseUrl) {
        const value = String(baseUrl || '').trim()
        return !value || value.endsWith('/') ? value : value + '/'
    }

    /**
     * Creates a disposable abort signal for a request timeout.
     * @param {number} timeoutMs Timeout in milliseconds.
     * @returns {{ signal?: AbortSignal, dispose: () => void }}
     */
    static #createTimeoutSignal(timeoutMs) {
        if (typeof AbortController !== 'function' || timeoutMs <= 0) {
            return { signal: undefined, dispose: () => {} }
        }

        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
        return {
            signal: controller.signal,
            dispose: () => clearTimeout(timeoutId)
        }
    }
}
