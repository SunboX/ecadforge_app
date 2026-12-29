/**
 * Decides which authored paths are already supplied before assigning a search
 * result an alias. A downloaded alias would otherwise hide a loose local file.
 */
export class EcadModelAssetIndex {
    #exact = new Map()
    #folded = new Map()

    /**
     * Indexes identities only, without touching model bytes.
     * @param {object[]} assets Sources at one priority level.
     */
    constructor(assets) {
        for (const asset of assets) {
            for (const path of EcadModelAssetIndex.#paths(asset)) {
                EcadModelAssetIndex.#add(this.#exact, path, asset)
                EcadModelAssetIndex.#add(
                    this.#folded,
                    path.toLowerCase(),
                    asset
                )
            }
        }
    }

    /**
     * Records a unique match or marks the key ambiguous.
     * @param {Map} index Path index.
     * @param {string} key File identity.
     * @param {object|string} value Owner of this identity.
     */
    static #add(index, key, value) {
        if (!index.has(key)) index.set(key, value)
        else if (index.get(key) !== value) index.set(key, null)
    }

    /**
     * Checks a path without relaxing URL identity.
     * @param {string} path Normalized authored path.
     * @returns {boolean}
     */
    has(path) {
        if (this.#exact.has(path)) return Boolean(this.#exact.get(path))
        return (
            EcadModelAssetIndex.#isFilesystemLikeAssetPath(path) &&
            Boolean(this.#folded.get(path.toLowerCase()))
        )
    }

    /**
     * Matches project files by full path, or by an unambiguous relative tail
     * when a user supplies a library folder or just the referenced file.
     * Repeated placements count as one reference. Never shorten a URL.
     * @param {Set<string>} paths Distinct references from this board.
     * @returns {Set<string>}
     */
    suppliedPaths(paths) {
        const supplied = new Set()
        if (!this.#exact.size) return supplied
        const owners = new Map()
        for (const path of paths) {
            if (this.has(path)) supplied.add(path)
            if (
                /^(?:[a-z][a-z0-9+.-]*:|\/)|(?:^|\/)\.{1,2}(?:\/|$)/iu.test(
                    path
                )
            ) {
                continue
            }
            const segments = path.split('/')
            for (let i = 0; i < segments.length; i++) {
                const tail = segments.slice(i).join('/')
                if (this.has(tail)) {
                    EcadModelAssetIndex.#add(owners, tail.toLowerCase(), path)
                }
            }
        }
        for (const path of owners.values()) {
            if (path) supplied.add(path)
        }
        return supplied
    }

    /**
     * Lists physical paths and explicit aliases. A file in another folder
     * must not pose as a separately supplied loose file by its display name.
     * @param {object} asset Asset descriptor.
     * @returns {Set<string>}
     */
    static #paths(asset) {
        const read = EcadModelAssetIndex.ownData
        const source = read(asset, 'source')
        const location =
            read(asset, 'relativePath') ||
            read(source, 'projectRelativePath') ||
            read(source, 'project_relative_path') ||
            read(source, 'relativePath') ||
            read(source, 'entryName')
        const paths = [
            location || read(asset, 'name'),
            read(asset, 'sourceUrl'),
            read(asset, 'url'),
            read(source, 'url'),
            read(source, 'uri'),
            ...EcadModelAssetIndex.aliases(asset)
        ]
        return new Set(paths.map(EcadModelAssetIndex.path).filter(Boolean))
    }

    /**
     * Reads public asset aliases without executing getters.
     * @param {object} asset Asset descriptor.
     * @returns {string[]}
     */
    static aliases(asset) {
        return EcadModelAssetIndex.#denseStringArray(
            EcadModelAssetIndex.ownData(asset, 'aliases')
        )
    }

    /**
     * Distinguishes previously downloaded results from supplied originals.
     * @param {object} asset Asset descriptor.
     * @returns {boolean}
     */
    static isDownload(asset) {
        return EcadModelAssetIndex.ownData(asset, 'source') === 'model-search'
    }

    /**
     * Returns string entries from a dense ordinary array without invoking
     * accessors.
     * @param {unknown} value Alias array candidate.
     * @returns {string[]}
     */
    static #denseStringArray(value) {
        let descriptors
        let prototype
        try {
            if (!Array.isArray(value)) {
                return []
            }
            descriptors = Object.getOwnPropertyDescriptors(value)
            prototype = Object.getPrototypeOf(value)
        } catch {
            return []
        }

        const length = descriptors.length?.value
        if (
            prototype !== Array.prototype ||
            !Number.isSafeInteger(length) ||
            length < 0
        ) {
            return []
        }

        const strings = []
        for (let index = 0; index < length; index += 1) {
            const descriptor = descriptors[String(index)]
            if (
                !descriptor ||
                descriptor.enumerable !== true ||
                !Object.hasOwn(descriptor, 'value')
            ) {
                return []
            }
            if (typeof descriptor.value === 'string') {
                strings.push(descriptor.value)
            }
        }
        return strings
    }

    /**
     * Reads one own data property without invoking accessors.
     * @param {unknown} value Record candidate.
     * @param {PropertyKey} key Property key.
     * @returns {unknown}
     */
    static ownData(value, key) {
        if (!value || typeof value !== 'object') {
            return undefined
        }

        try {
            const descriptor = Object.getOwnPropertyDescriptor(value, key)
            return descriptor && Object.hasOwn(descriptor, 'value')
                ? descriptor.value
                : undefined
        } catch {
            return undefined
        }
    }

    /**
     * Normalizes path separators without discarding variables, URL origins,
     * or other authored identity.
     * @param {unknown} value Raw path candidate.
     * @returns {string}
     */
    static path(value) {
        return typeof value === 'string'
            ? value.trim().replaceAll('\\', '/')
            : ''
    }

    /**
     * Returns true when a path can use the conservative filesystem case-folded
     * fallback. URI schemes and protocol-relative URLs remain case-sensitive.
     * @param {string} value Normalized authored path.
     * @returns {boolean}
     */
    static #isFilesystemLikeAssetPath(value) {
        if (/^[a-z]:\//iu.test(value)) return true
        if (/^[a-z][a-z0-9+.-]*:/iu.test(value)) return false
        return !value.startsWith('/')
    }
}
