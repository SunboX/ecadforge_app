import { ArchiveEntryPath } from 'circuitjson-toolkit/project'

const ARCHIVE_SUFFIX = /\.zip$/iu

/**
 * Names project files the way the toolkit project loaders do. A file inside a
 * ZIP archive lies in a folder that has the name of the archive.
 */
export class EcadProjectPath {
    /**
     * Normalizes the path of a project file.
     * @param {unknown} name File path.
     * @returns {string} Normalized path, or the name when it is no relative path.
     */
    static normalize(name) {
        const text = String(name || '')
        try {
            return ArchiveEntryPath.normalize(text)
        } catch {
            return text
        }
    }

    /**
     * Returns the folder that stands for an archive among the project files.
     * @param {unknown} name File path.
     * @returns {string} Folder of the archive, or an empty text when the file is no archive.
     */
    static archiveFolder(name) {
        const path = EcadProjectPath.normalize(name)
        return ARCHIVE_SUFFIX.test(path) ? path.replace(ARCHIVE_SUFFIX, '') : ''
    }

    /**
     * Returns whether a path is a file of the user. Operating systems and tools
     * add files and folders of their own to projects and archives.
     * @param {unknown} name File path.
     * @returns {boolean} Whether the file belongs to the project.
     */
    static isVisible(name) {
        const parts = String(name || '')
            .split(/[\\/]+/u)
            .filter(Boolean)
        return (
            parts.length > 0 &&
            !parts.some((part) => part === '__MACOSX' || part.startsWith('.'))
        )
    }
}
