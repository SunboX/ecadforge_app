import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import { KicadSheetPath } from '../KicadSheetPath.mjs'
import { KicadProjectDrawingSheet } from 'kicad-toolkit/extensions'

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
                    directoryHandle,
                    selectedFiles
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
     * be read while it is searched rejects instead. `onChosen` is called once a
     * folder was chosen, before it is searched.
     * @param {{ windowRef?: Window | { showDirectoryPicker?: (options?: object) => Promise<any> } | null, activity?: object, onChosen?: () => void }} [options] Browser integration options.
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
        options.onChosen?.()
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
     * Collects the files of one drop. Files dropped on their own are passed on
     * as they are. A dropped folder stands for the supported files inside it,
     * as a chosen folder does. A folder that cannot be read rejects.
     * @param {DataTransfer} transfer Data of the drop.
     * @param {{ activity?: object }} [options] Optional progress indicator.
     * @returns {Promise<File[]>}
     */
    static async collectDrop(transfer, options = {}) {
        // The browser empties the transfer with the end of the event, so
        // everything is taken from it before the first pause.
        const files = Array.from(transfer?.files || [])
        const entries = Array.from(transfer?.items || [])
            .filter((item) => item?.kind === 'file')
            .map((item) => item.webkitGetAsEntry?.())
            .filter(Boolean)
        if (!entries.some((entry) => entry.isDirectory)) return files

        const scan = options.activity?.start('progress.scanning')
        try {
            const collected = []
            for (const entry of entries) {
                collected.push(
                    ...(await LocalFileSelectionCollector.#collectEntryFiles(
                        entry,
                        !entry.isDirectory
                    ))
                )
            }
            return collected
        } finally {
            scan?.finish()
        }
    }

    /**
     * Collects the files of one dropped entry and of the folders below it.
     * @param {any} entry Dropped file or folder entry.
     * @param {boolean} keepUnsupported Whether files without a supported format are kept.
     * @returns {Promise<File[]>}
     */
    static async #collectEntryFiles(entry, keepUnsupported) {
        if (entry.isDirectory) {
            const files = []
            for (const child of await LocalFileSelectionCollector.#readEntries(
                entry
            )) {
                files.push(
                    ...(await LocalFileSelectionCollector.#collectEntryFiles(
                        child,
                        false
                    ))
                )
            }
            return files
        }

        if (
            !keepUnsupported &&
            !LocalFileSelectionCollector.#isSupportedFolderFile(entry.name)
        ) {
            return []
        }

        const file = await new Promise((resolve, reject) =>
            entry.file(resolve, reject)
        )
        return [
            LocalFileSelectionCollector.#withRelativePath(
                file,
                LocalFileSelectionCollector.#joinPath([
                    entry.fullPath || file.name
                ])
            )
        ]
    }

    /**
     * Reads all entries of one dropped folder. A browser hands them out in
     * several portions and ends with an empty one.
     * @param {any} directoryEntry Dropped folder entry.
     * @returns {Promise<any[]>}
     */
    static async #readEntries(directoryEntry) {
        const reader = directoryEntry.createReader()
        const entries = []
        for (;;) {
            const portion = await new Promise((resolve, reject) =>
                reader.readEntries(resolve, reject)
            )
            if (!portion.length) return entries
            entries.push(...portion)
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
     * @param {File[]} selectedFiles Files already selected.
     * @returns {Promise<File[]>}
     */
    static async #collectCompanionFiles(directoryHandle, selectedFiles) {
        const types = selectedFiles.map(
            (file) => EcadFormatRegistry.resolveNativeRole(file.name)?.fileType
        )
        const needsProject =
            types.includes('kicad_sch') && !types.includes('kicad_pro')
        const sheets = new Map()
        const companions =
            await LocalFileSelectionCollector.#collectDirectoryFiles(
                directoryHandle,
                [],
                (name, handle, path) => {
                    const type =
                        EcadFormatRegistry.resolveNativeRole(name)?.fileType
                    if (type === 'kicad_sch') sheets.set(path, handle)
                    return (
                        EcadFormatRegistry.isCompanionAsset(name) ||
                        (needsProject && type === 'kicad_pro')
                    )
                }
            )
        if (sheets.size) {
            await LocalFileSelectionCollector.#collectLinkedSheets(
                selectedFiles,
                companions,
                sheets
            )
        }
        return companions
    }

    /**
     * Walks only the links of selected sheets and project roots. Paths stay
     * relative to the granted folder, whose index is the only source of files.
     * @param {File[]} selectedFiles Files chosen explicitly.
     * @param {File[]} companions Project context and additional sheets to open.
     * @param {Map<string, FileSystemFileHandle>} sheets Schematics in the chosen folder.
     */
    static async #collectLinkedSheets(selectedFiles, companions, sheets) {
        const selected = new Map(
            selectedFiles.map((file) => [
                file.webkitRelativePath || file.name,
                file
            ])
        )
        const pending = new Map()
        for (const path of selected.keys()) {
            if (/\.kicad_sch$/iu.test(path)) pending.set(path, '')
        }
        const projects = [...selectedFiles, ...companions].filter((file) =>
            /\.kicad_pro$/iu.test(file.name)
        )
        for (const project of projects) {
            const path = project.webkitRelativePath || project.name
            const directory = path.slice(0, path.lastIndexOf('/') + 1)
            const members = [...selected.keys()].filter((name) =>
                name.startsWith(directory)
            )
            if (!members.length) continue
            for (const member of members) {
                if (pending.has(member)) pending.set(member, path)
            }
            try {
                const buffer = await project.arrayBuffer()
                // A project found beside a selected child only needs to
                // supply its root when the root carries the embedded layout.
                const roots = selected.has(path)
                    ? KicadSheetPath.roots(buffer, path)
                    : KicadProjectDrawingSheet.embeddedRoots(buffer, path)
                for (const root of roots) pending.set(root, path)
            } catch {
                // An unavailable project does not prevent reading a selected sheet.
            }
        }

        // Map iteration includes newly discovered paths. Retaining each key
        // also prevents cycles and duplicate reads of shared child sheets.
        for (const [path, project] of pending) {
            const original = selected.get(path)
            if (!original && !sheets.has(path)) continue
            try {
                const file = original || (await sheets.get(path).getFile())
                const buffer = await file.arrayBuffer()
                if (!original) {
                    companions.push(
                        LocalFileSelectionCollector.#withRelativePath(
                            file,
                            path
                        )
                    )
                }
                for (const child of KicadSheetPath.children(
                    buffer,
                    path,
                    project
                )) {
                    if (!pending.has(child)) pending.set(child, project)
                }
            } catch {
                // A linked sheet may have disappeared since the folder scan.
            }
        }
    }

    /**
     * Recursively collects files from a directory handle.
     * @param {any} directoryHandle Browser directory handle.
     * @param {string[]} pathParts Path parts relative to the chosen folder.
     * @param {(fileName: string, handle: any, path: string) => boolean} shouldIncludeFile File predicate.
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
            const path = LocalFileSelectionCollector.#joinPath([
                ...pathParts,
                entryName
            ])
            if (
                entryHandle?.kind !== 'file' ||
                !shouldIncludeFile(entryName, entryHandle, path)
            ) {
                continue
            }

            const file = await entryHandle.getFile()
            files.push(
                LocalFileSelectionCollector.#withRelativePath(file, path)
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
