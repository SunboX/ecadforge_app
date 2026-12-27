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

    /**
     * Measures how far a project file lies from another one.
     * @param {string} from Path of the file to start at.
     * @param {string} to Path of the other file.
     * @returns {number[]} Folders to go up, folders to go down, and 0 for files that share their bare name or else 1.
     */
    static distance(from, to) {
        const [start, end] = [from, to].map((name) => {
            const steps = name.replaceAll('\\', '/').split('/').filter(Boolean)
            const bareName = (steps.pop() || '').replace(/\.[^.]*$/u, '')
            return { folders: steps, bareName }
        })
        const isApart = start.folders.findIndex(
            (folder, index) => folder !== end.folders[index]
        )
        const shared = isApart < 0 ? start.folders.length : isApart
        return [
            start.folders.length - shared,
            end.folders.length - shared,
            start.bareName === end.bareName ? 0 : 1
        ]
    }

    /**
     * Compares two distances, or other lists that rank files. The first
     * difference decides.
     * @param {number[]} left Left list.
     * @param {number[]} right Right list.
     * @returns {number} Negative when the left one is nearer.
     */
    static compareDistances(left, right) {
        const index = left.findIndex((value, at) => value !== right[at])
        return index < 0 ? 0 : left[index] - right[index]
    }
}
