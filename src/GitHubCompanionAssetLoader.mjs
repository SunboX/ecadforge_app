import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { GitSourceUrlResolver } from './GitSourceUrlResolver.mjs'

/**
 * Discovers and fetches project-local hosted Git companion model assets.
 */
export class GitHubCompanionAssetLoader {
    static #parallelDownloads = 3

    /**
     * Resolves conventional Altium project-local companion model files.
     * @param {{ provider?: string, apiUrl?: string, projectPath?: string, ref?: string, directoryPath?: string } | string} directorySource Git host folder source.
     * @param {object[]} entries Project folder listing used to find the manifest.
     * @param {(apiUrl: string) => Promise<object[]>} fetchJson JSON fetcher.
     * @returns {Promise<{ rawUrl: string, fileName: string, relativePath: string, format: string }[]>}
     */
    static async resolveAltiumProjectAssets(
        directorySource,
        entries,
        fetchJson
    ) {
        const modelFolderPath = GitSourceUrlResolver.findChildDirectoryName(
            entries,
            directorySource,
            '3D Bodies'
        )
        if (!modelFolderPath) {
            return []
        }

        const modelEntries =
            await GitHubCompanionAssetLoader.#fetchOptionalJson(
                GitSourceUrlResolver.buildChildDirectoryApiUrl(
                    directorySource,
                    modelFolderPath
                ),
                fetchJson
            )

        return modelEntries
            .map((entry) => {
                const file = GitSourceUrlResolver.resolveDirectoryFile(
                    entry,
                    directorySource
                )
                const asset =
                    GitHubCompanionAssetLoader.#buildCompanionAssetFile(
                        modelFolderPath,
                        file
                    )
                if (asset && directorySource?.provider !== 'gitlab') {
                    asset.githubEntry = entry
                }
                return asset
            })
            .filter(Boolean)
    }

    /**
     * A free slot takes the next model, even while a large earlier file is
     * still downloading. Keep the original order for model path resolution.
     * @param {object[]} assetFiles Already known companions.
     * @param {(rawUrl: string, file: object) => Promise<ArrayBuffer>} fetchArrayBuffer Binary fetcher.
     * @param {Promise<object[]>} [deferredFiles] Files referenced by later project documents.
     * @returns {Promise<{ name: string, relativePath: string, data: Uint8Array, format: string, source: { uri: string, fileName: string } }[]>}
     */
    static async loadAssetFiles(assetFiles, fetchArrayBuffer, deferredFiles) {
        const files = []
        const seen = new Set()
        /** @param {object[]} batch Newly discovered companions in project order. */
        const append = (batch) => {
            for (const file of batch || []) {
                const key = String(file?.relativePath || '').toLowerCase()
                if (!key || !file.rawUrl || !file.format || seen.has(key))
                    continue
                seen.add(key)
                files.push(file)
            }
        }
        append(assetFiles)
        const additional = deferredFiles?.then(append)
        const assets = []
        let next = 0

        /** @returns {Promise<void>} Drains one download slot, including any later files. */
        const download = async () => {
            for (;;) {
                if (next === files.length && additional) await additional
                if (next === files.length) return
                const index = next++
                const { rawUrl, relativePath, format, fileName } = files[index]
                try {
                    const buffer = await fetchArrayBuffer(rawUrl, files[index])
                    assets[index] = {
                        name:
                            fileName ||
                            GitHubCompanionAssetLoader.#basename(relativePath),
                        relativePath,
                        data: new Uint8Array(buffer),
                        format,
                        source: { uri: rawUrl, fileName: relativePath }
                    }
                } catch {
                    // A missing model leaves the other companions usable.
                }
            }
        }
        await Promise.all([
            additional,
            ...Array.from(
                { length: GitHubCompanionAssetLoader.#parallelDownloads },
                download
            )
        ])
        return assets.filter(Boolean)
    }

    /**
     * Fetches an optional hosted Git folder listing.
     * @param {string} apiUrl Git host folder API URL.
     * @param {(apiUrl: string) => Promise<object[]>} fetchJson JSON fetcher.
     * @returns {Promise<object[]>}
     */
    static async #fetchOptionalJson(apiUrl, fetchJson) {
        try {
            return await fetchJson(apiUrl)
        } catch (_error) {
            return []
        }
    }

    /**
     * Builds one companion asset descriptor.
     * @param {string} folderPath Project-relative folder path.
     * @param {{ fileName: string, rawUrl: string } | null} file Hosted Git file.
     * @returns {{ rawUrl: string, fileName: string, relativePath: string, format: string } | null}
     */
    static #buildCompanionAssetFile(folderPath, file) {
        if (!file) {
            return null
        }

        const relativePath = GitHubCompanionAssetLoader.#normalizeAssetPath(
            folderPath + '/' + file.fileName
        )
        if (!EcadFormatRegistry.isModelFile(relativePath)) {
            return null
        }

        return {
            ...file,
            relativePath,
            format: EcadFormatRegistry.resolveCompanionFormat(relativePath)
        }
    }

    /**
     * Normalizes a discovered project-local companion asset path.
     * @param {string} relativePath Candidate relative path.
     * @returns {string}
     */
    static #normalizeAssetPath(relativePath) {
        const parts = String(relativePath || '')
            .replace(/^\.\/+/, '')
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)

        if (!parts.length || parts.includes('..')) {
            return ''
        }

        return parts.join('/')
    }

    /**
     * Returns the last slash-delimited path part.
     * @param {string} path Path-like value.
     * @returns {string}
     */
    static #basename(path) {
        return (
            String(path || '')
                .split('/')
                .filter(Boolean)
                .at(-1) || ''
        )
    }
}
