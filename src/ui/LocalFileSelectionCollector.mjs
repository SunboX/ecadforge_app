import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'

/**
 * Collects local file-input selections plus optional browser directory assets.
 */
export class LocalFileSelectionCollector {
    /**
     * Expands a normal file-picker selection with one optional KiCad companion
     * directory when the browser exposes the File System Access API.
     * @param {File[]} files Files selected from the native file picker.
     * @param {{ windowRef?: Window | { showDirectoryPicker?: (options?: object) => Promise<any> } | null, activity?: object }} [options] Browser integration options.
     * @returns {Promise<File[]>}
     */
    static async collectFileInputSelection(files, options = {}) {
        const selectedFiles = LocalFileSelectionCollector.#array(files)
        if (
            !LocalFileSelectionCollector.#shouldRequestCompanionDirectory(
                selectedFiles
            )
        ) {
            return selectedFiles
        }

        const windowRef = options.windowRef || globalThis
        if (typeof windowRef?.showDirectoryPicker !== 'function') {
            return selectedFiles
        }

        let scan
        try {
            const directoryHandle = await windowRef.showDirectoryPicker({
                id: 'kicad-companion-assets',
                mode: 'read'
            })
            scan = options.activity?.start('progress.scanning')
            const companionFiles =
                await LocalFileSelectionCollector.#collectCompanionFiles(
                    directoryHandle
                )

            return LocalFileSelectionCollector.#dedupeFiles([
                ...selectedFiles,
                ...companionFiles
            ])
        } catch {
            return selectedFiles
        } finally {
            scan?.finish()
        }
    }

    /**
     * Collects supported ECAD files from a browser-selected directory handle.
     * The result tells three outcomes apart: no folder was chosen, the chosen
     * folder holds no supported file, or it holds some. A folder that cannot
     * be read while it is searched rejects instead.
     * @param {{ windowRef?: Window | { showDirectoryPicker?: (options?: object) => Promise<any> } | null, activity?: object }} [options] Browser integration options.
     * @returns {Promise<File[] | null>} Supported files of the chosen folder, an empty list when it holds none, or null when no folder was chosen.
     */
    static async collectFolderInputSelection(options = {}) {
        const windowRef = options.windowRef || globalThis
        if (typeof windowRef?.showDirectoryPicker !== 'function') {
            return null
        }

        let directoryHandle
        try {
            directoryHandle = await windowRef.showDirectoryPicker({
                id: 'local-project-folder',
                mode: 'read'
            })
        } catch {
            // The picker was closed, or the browser did not show it. Either
            // way no folder was chosen, so there is nothing to report.
            return null
        }
        const scan = options.activity?.start('progress.scanning')
        try {
            return await LocalFileSelectionCollector.#collectDirectoryFiles(
                directoryHandle,
                [],
                LocalFileSelectionCollector.#isSupportedFolderFile
            )
        } finally {
            scan?.finish()
        }
    }

    /**
     * Keeps the files of a chosen folder that ECAD Forge can open. Browsers
     * without directory handles pass every file of the folder at once.
     * @param {ArrayLike<File> | Iterable<File> | null | undefined} files Files of the chosen folder.
     * @returns {File[]}
     */
    static selectSupportedFolderFiles(files) {
        return Array.from(files || []).filter((file) =>
            LocalFileSelectionCollector.#isSupportedFolderFile(file?.name)
        )
    }

    /**
     * Returns true when selected files are KiCad documents that may reference
     * local symbol, footprint, or 3D model folders.
     * @param {File[]} files Selected files.
     * @returns {boolean}
     */
    static #shouldRequestCompanionDirectory(files) {
        return files.some((file) => {
            const role = EcadFormatRegistry.resolveNativeRole(file?.name)
            return role?.sourceFormat === 'kicad'
        })
    }

    /**
     * Recursively collects supported companion files from a directory handle.
     * @param {any} directoryHandle Browser directory handle.
     * @param {string[]} [pathParts] Path parts relative to the chosen folder.
     * @returns {Promise<File[]>}
     */
    static async #collectCompanionFiles(directoryHandle, pathParts = []) {
        return LocalFileSelectionCollector.#collectDirectoryFiles(
            directoryHandle,
            pathParts,
            EcadFormatRegistry.isCompanionAsset
        )
    }

    /**
     * Recursively collects files from a directory handle.
     * @param {any} directoryHandle Browser directory handle.
     * @param {string[]} pathParts Path parts relative to the chosen folder.
     * @param {(fileName: string) => boolean} shouldIncludeFile File predicate.
     * @returns {Promise<File[]>}
     */
    static async #collectDirectoryFiles(
        directoryHandle,
        pathParts,
        shouldIncludeFile
    ) {
        const files = []

        for await (const [
            entryName,
            entryHandle
        ] of LocalFileSelectionCollector.#entries(directoryHandle)) {
            if (entryHandle?.kind === 'directory') {
                files.push(
                    ...(await LocalFileSelectionCollector.#collectDirectoryFiles(
                        entryHandle,
                        [...pathParts, entryName],
                        shouldIncludeFile
                    ))
                )
                continue
            }

            // The entry name is the file name, so only files that are kept get
            // read. Another file that is locked or gone cannot fail the folder.
            if (entryHandle?.kind !== 'file' || !shouldIncludeFile(entryName)) {
                continue
            }

            const file = await entryHandle.getFile()
            files.push(
                LocalFileSelectionCollector.#withRelativePath(
                    file,
                    LocalFileSelectionCollector.#joinPath([
                        ...pathParts,
                        file.name
                    ])
                )
            )
        }

        return files
    }

    /**
     * Returns true when a directory file is useful local ECAD input.
     * @param {string} fileName File name.
     * @returns {boolean}
     */
    static #isSupportedFolderFile(fileName) {
        return (
            EcadFormatRegistry.isNativeDocument(fileName) ||
            EcadFormatRegistry.isCompanionAsset(fileName)
        )
    }

    /**
     * Reads directory entries from modern and older Chromium-compatible handles.
     * @param {any} directoryHandle Browser directory handle.
     * @returns {AsyncGenerator<[string, any]>}
     */
    static async *#entries(directoryHandle) {
        if (typeof directoryHandle?.entries === 'function') {
            yield* directoryHandle.entries()
            return
        }

        if (typeof directoryHandle?.values === 'function') {
            for await (const entryHandle of directoryHandle.values()) {
                yield [String(entryHandle?.name || ''), entryHandle]
            }
        }
    }

    /**
     * Wraps a File with a path relative to the user-selected companion folder.
     * @param {File} file Browser file.
     * @param {string} relativePath Path relative to the chosen directory.
     * @returns {File}
     */
    static #withRelativePath(file, relativePath) {
        return {
            name: String(file?.name || relativePath.split('/').pop() || ''),
            webkitRelativePath: relativePath,
            size: Number(file?.size || 0),
            type: String(file?.type || ''),
            lastModified: Number(file?.lastModified || 0),
            arrayBuffer: () => file.arrayBuffer(),
            stream:
                typeof file?.stream === 'function'
                    ? () => file.stream()
                    : undefined,
            text:
                typeof file?.text === 'function'
                    ? () => file.text()
                    : undefined,
            slice:
                typeof file?.slice === 'function'
                    ? (...args) => file.slice(...args)
                    : undefined,
            sourceFile: file
        }
    }

    /**
     * Deduplicates files by browser relative path or file name.
     * @param {File[]} files Files to dedupe.
     * @returns {File[]}
     */
    static #dedupeFiles(files) {
        const deduped = new Map()

        for (const file of files) {
            const key = String(
                file?.webkitRelativePath || file?.name || ''
            ).toLowerCase()
            if (key) {
                deduped.set(key, file)
            }
        }

        return [...deduped.values()]
    }

    /**
     * Joins untrusted path parts into a browser-style relative path.
     * @param {string[]} pathParts Path parts.
     * @returns {string}
     */
    static #joinPath(pathParts) {
        return pathParts
            .flatMap((part) =>
                String(part || '')
                    .replaceAll('\\', '/')
                    .split('/')
            )
            .filter(Boolean)
            .join('/')
    }

    /**
     * Normalizes an optional file array.
     * @param {File[] | null | undefined} files Files.
     * @returns {File[]}
     */
    static #array(files) {
        return Array.isArray(files) ? files : []
    }
}
