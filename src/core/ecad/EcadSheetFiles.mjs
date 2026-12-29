import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { KicadSheetPath } from '../../KicadSheetPath.mjs'
import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'

/** @typedef {{ id: string, documentModel: object, opening?: number }} Entry */

/**
 * Finds the open drawings that the sheet symbols of a drawing name. A symbol
 * only leads to files that were opened together with its own drawing.
 */
export class EcadSheetFiles {
    /** Extension of the schematics whose symbols may leave out the folder. */
    static #ALTIUM_SHEET = /\.schdoc$/iu

    /** @type {Map<number | undefined, Map<string, { name: string, entry: Entry }[]>>} Files by opening and case-folded path. */
    #openings = new Map()

    /**
     * @param {Entry[]} documents Available documents.
     */
    constructor(documents) {
        for (const entry of documents) {
            if (!this.#openings.has(entry.opening))
                this.#openings.set(entry.opening, new Map())
            const files = this.#openings.get(entry.opening)
            const name = EcadDocumentType.fileName(
                entry.documentModel
            ).replaceAll('\\', '/')
            const key = name.toLowerCase()
            if (!files.has(key)) files.set(key, [])
            files.get(key).push({ name, entry })
        }
    }

    /**
     * Prefers an exact spelling. Ambiguous names must never open the wrong
     * drawing.
     * @param {Entry} parent Drawing that contains the symbol.
     * @param {string} sheetFile File that the symbol names.
     * @returns {Entry | null} Unambiguous target other than the drawing itself.
     */
    resolve(parent, sheetFile) {
        const files = this.#openings.get(parent.opening) || new Map()
        const { path, candidates } = EcadSheetFiles.#ALTIUM_SHEET.test(
            String(sheetFile || '').trim()
        )
            ? EcadSheetFiles.#altiumFiles(files, parent, sheetFile)
            : EcadSheetFiles.#kicadFiles(files, parent, sheetFile)
        const exact = candidates.filter(({ name }) => name === path)
        const matches = exact.length ? exact : candidates
        return matches.length === 1 && matches[0].entry.id !== parent.id
            ? matches[0].entry
            : null
    }

    /**
     * Finds the files that a KiCad symbol may name.
     * @param {Map<string, { name: string, entry: Entry }[]>} files Files of the opening.
     * @param {Entry} parent Drawing that contains the symbol.
     * @param {string} sheetFile File that the symbol names.
     * @returns {{ path: string, candidates: { name: string, entry: Entry }[] }}
     */
    static #kicadFiles(files, parent, sheetFile) {
        const native = KicadExtensionResolver.nativeModel(parent.documentModel)
        const path = KicadSheetPath.resolve(
            EcadDocumentType.fileName(parent.documentModel),
            sheetFile,
            native?.schematic?.sheet?.projectFileName
        )
        return {
            path,
            candidates: (path && files.get(path.toLowerCase())) || []
        }
    }

    /**
     * Finds the files that an Altium symbol may name. The project lists the
     * folders of the files, the symbol often states the bare name only.
     * @param {Map<string, { name: string, entry: Entry }[]>} files Files of the opening.
     * @param {Entry} parent Drawing that contains the symbol.
     * @param {string} sheetFile File that the symbol names.
     * @returns {{ path: string, candidates: { name: string, entry: Entry }[] }}
     */
    static #altiumFiles(files, parent, sheetFile) {
        const own = EcadDocumentType.fileName(parent.documentModel).replaceAll(
            '\\',
            '/'
        )
        const stated = sheetFile.trim().replaceAll('\\', '/')
        const path = EcadProjectPath.normalize(
            own.slice(0, own.lastIndexOf('/') + 1) + stated
        )
        const beside = files.get(path.toLowerCase())
        if (beside) return { path, candidates: beside }

        const bareName = stated.split('/').at(-1).toLowerCase()
        return {
            path,
            candidates: [...files]
                .filter(([key]) => key.split('/').at(-1) === bareName)
                .flatMap(([, found]) => found)
        }
    }
}
