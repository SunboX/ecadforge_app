import { EcadDocumentType } from './ecad/EcadDocumentType.mjs'

/**
 * Tells which files and documents of a session belong together. What was opened
 * together with boards belongs to these boards, because other projects use the
 * same names for other files. What was opened without a board, such as a folder
 * of 3D models or a single sheet, serves every board.
 *
 * Every step in which a user opens something has a number. Documents carry it as
 * `opening`, and files as `openings`, because the same file may come again.
 */
export class OpenedFiles {
    /**
     * Lists the companion files that a document may use. The files opened with
     * it come first, and among them those nearest to it in the folders.
     * @param {{ documents?: { documentModel: object, opening?: number }[], sessionAssets?: { relativePath: string, openings?: number[] }[] }} snapshot Current app state.
     * @param {object | null | undefined} documentModel Document. All files are listed for one that is not open.
     * @returns {object[]}
     */
    static assetsOf(snapshot, documentModel) {
        const { own, shared } = OpenedFiles.#sort(
            snapshot,
            documentModel,
            snapshot.sessionAssets,
            (asset) => ({
                openings: asset.openings || [],
                path: asset.relativePath
            })
        )
        // Two files with one path would make the choice of a model ambiguous.
        const paths = new Set(own.map(OpenedFiles.#assetPath))
        return [
            ...own,
            ...shared.filter(
                (asset) => !paths.has(OpenedFiles.#assetPath(asset))
            )
        ]
    }

    /**
     * Lists the documents that show the same design as a document, in the order
     * of `assetsOf`.
     * @param {{ documents?: { documentModel: object, opening?: number }[] }} snapshot Current app state.
     * @param {object | null | undefined} documentModel Document. All documents are listed for one that is not open.
     * @returns {{ id: string, documentModel: object, opening?: number }[]}
     */
    static documentsOf(snapshot, documentModel) {
        const { own, shared } = OpenedFiles.#sort(
            snapshot,
            documentModel,
            snapshot.documents,
            (entry) => ({
                openings: entry.opening ? [entry.opening] : [],
                path: EcadDocumentType.fileName(entry.documentModel)
            })
        )
        return [...own, ...shared]
    }

    /**
     * Leaves out what belongs to other boards.
     * @template T
     * @param {{ documents?: { documentModel: object, opening?: number }[] }} snapshot Current app state.
     * @param {object | null | undefined} documentModel Document.
     * @param {T[] | undefined} entries Files or documents.
     * @param {(entry: T) => { openings: number[], path: string }} describe Reads when an entry was opened and where it lies.
     * @returns {{ own: T[], shared: T[] }} Entries opened with the document, the nearest first, and the others.
     */
    static #sort(snapshot, documentModel, entries, describe) {
        const documents = snapshot.documents || []
        const boards = new Set(
            documents
                .filter((entry) => OpenedFiles.#isBoard(entry.documentModel))
                .map(({ opening }) => opening)
        )
        const opening = documents.find(
            (entry) => entry.documentModel === documentModel
        )?.opening
        const servesAll = !opening || !boards.has(opening)
        const home = OpenedFiles.#steps(
            EcadDocumentType.fileName(documentModel)
        ).slice(0, -1)
        const own = []
        const shared = []

        for (const entry of entries || []) {
            const { openings, path } = describe(entry)
            if (opening && openings.includes(opening)) {
                own.push({
                    entry,
                    nearness: OpenedFiles.#nearness(home, path)
                })
            } else if (
                servesAll ||
                !openings.length ||
                openings.some((number) => !boards.has(number))
            ) {
                shared.push(entry)
            }
        }
        return {
            own: own
                .sort((left, right) => right.nearness - left.nearness)
                .map(({ entry }) => entry),
            shared
        }
    }

    /**
     * Tells whether a document is a board. A library of footprints is none.
     * @param {object} documentModel Document.
     * @returns {boolean}
     */
    static #isBoard(documentModel) {
        return (
            EcadDocumentType.isPcb(documentModel) &&
            !EcadDocumentType.isLibrary(documentModel)
        )
    }

    /**
     * Counts the folders that a path shares with a document from the top.
     * @param {string[]} home Folders of the document.
     * @param {string} path Path of a file.
     * @returns {number}
     */
    static #nearness(home, path) {
        const folders = OpenedFiles.#steps(path).slice(0, -1)
        const end = home.findIndex((folder, index) => folder !== folders[index])
        return end < 0 ? home.length : end
    }

    /**
     * Returns the path of a companion file with one kind of separators.
     * @param {{ relativePath: string }} asset Companion file.
     * @returns {string}
     */
    static #assetPath(asset) {
        return OpenedFiles.#steps(asset.relativePath).join('/')
    }

    /**
     * Splits a path into its folders and its file name.
     * @param {string | undefined} path Path of a file.
     * @returns {string[]}
     */
    static #steps(path) {
        return String(path || '')
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)
    }
}
