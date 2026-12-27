import { AppControllerParserData } from './AppControllerParserData.mjs'
import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'

/**
 * Resolves local files that should be submitted to the ECAD parser.
 */
export class AppControllerLocalFileParserFiles {
    /**
     * Reads each source through the normal parser-entry path and counts finished reads.
     * @param {File[]} files Native documents.
     * @param {File[]} companions Session assets.
     * @param {object} [activity] Optional progress indicator.
     * @returns {Promise<object[]>} Entries in selection order.
     */
    static async read(files, companions, activity) {
        const sources = this.resolve(files, companions)
        let completed = 0,
            bytesRead = 0
        const bytes = sources.reduce((sum, file) => sum + (file.size || 0), 0)
        const total = sources.length
        activity?.read({ completed, total, bytesRead, bytes })
        return Promise.all(
            sources.map(async (file) => {
                const entry =
                    await AppControllerParserData.buildParserEntry(file)
                bytesRead += file.size || 0
                ++completed
                activity?.read({
                    completed,
                    total,
                    detail: file.name,
                    bytesRead,
                    bytes
                })
                return entry
            })
        )
    }

    /**
     * Resolves selected files that should be sent to the parser.
     * @param {File[]} nativeFiles Files that create viewer documents.
     * @param {File[]} companionFiles Supported local companion assets.
     * @returns {File[]}
     */
    static resolve(nativeFiles, companionFiles) {
        const hasKiCadNative = nativeFiles.some((file) => {
            return (
                EcadFormatRegistry.resolveNativeRole(file?.name)
                    ?.sourceFormat === 'kicad'
            )
        })

        if (!hasKiCadNative) {
            return nativeFiles
        }

        const kicadCompanions = companionFiles.filter((file) => {
            const format = EcadFormatRegistry.resolveCompanionFormat(file?.name)
            return format === 'kicad-library' || format === 'kicad-worksheet'
        })

        return AppControllerLocalFileParserFiles.#dedupeByRelativePath([
            ...nativeFiles,
            ...kicadCompanions
        ])
    }

    /**
     * Deduplicates browser File objects by their project-relative path.
     * @param {File[]} files Selected files.
     * @returns {File[]}
     */
    static #dedupeByRelativePath(files) {
        const deduped = new Map()

        for (const file of files || []) {
            const key = String(
                file?.webkitRelativePath || file?.name || ''
            ).toLowerCase()
            if (key) {
                deduped.set(key, file)
            }
        }

        return [...deduped.values()]
    }
}
