import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { EcadSheetFiles } from './EcadSheetFiles.mjs'

/** @typedef {import('./EcadSheetFiles.mjs').Entry} Entry */

/**
 * Tells which drawings a design still shows.
 *
 * KiCad deletes only the symbol of a sheet, not its file. Such a file stays in
 * the folder with the references that its parts had, which by now may belong to
 * other parts of the board. Every file states the sheet symbols that lead to
 * it, so that the open drawings can tell whether they still do.
 */
export class EcadSheetUses {
    /** @type {Entry[]} */
    #documents

    /** @type {EcadSheetFiles} */
    #files

    /** @type {Map<Entry, boolean>} Whether a design has dropped a drawing. */
    #dropped = new Map()

    /**
     * @param {Entry[]} documents Open documents.
     * @param {EcadSheetFiles} [files] Files of these documents.
     */
    constructor(documents, files = new EcadSheetFiles(documents)) {
        this.#documents = documents
        this.#files = files
    }

    /**
     * Lists the drawings that the open designs show no more.
     * @param {Entry[]} documents Open documents.
     * @returns {Set<object>} Their document models.
     */
    static droppedModels(documents) {
        const uses = new EcadSheetUses(documents)
        return new Set(
            documents
                .filter((document) => uses.isDropped(document))
                .map(({ documentModel }) => documentModel)
        )
    }

    /**
     * Tells whether the open designs show a drawing no more. A place in another
     * design tells nothing, since its root sheet is not open.
     * @param {Entry} document Drawing.
     * @returns {boolean} False also where the open documents do not prove it.
     */
    isDropped(document) {
        if (!this.#dropped.has(document)) {
            const known = (
                EcadSheetUses.#schematic(document)?.sheet?.uses || []
            )
                .map(({ path }) => this.#leadsTo(document, path))
                .filter((leads) => leads !== null)
            this.#dropped.set(
                document,
                known.length > 0 && !known.includes(true)
            )
        }
        return this.#dropped.get(document)
    }

    /**
     * Tells whether a design has dropped one of the places where it showed a
     * drawing.
     * @param {Entry} document Drawing.
     * @param {string} path Place that the file states.
     * @returns {boolean} False also where the open documents do not prove it.
     */
    isDroppedPlace(document, path) {
        return this.#leadsTo(document, path) === false
    }

    /**
     * Tells whether the sheet symbols on a path lead to a drawing. Copies of a
     * design share the identifiers, so that one of them is enough.
     * @param {Entry} document Drawing.
     * @param {string} path Identifiers of the root sheet and the sheet symbols.
     * @returns {boolean | null} Null where the root sheet is not open.
     */
    #leadsTo(document, path) {
        const [rootId, ...symbolIds] = path.split('/').filter(Boolean)
        const roots = this.#documents.filter(
            (entry) =>
                rootId &&
                entry.opening === document.opening &&
                EcadSheetUses.#schematic(entry)?.sheet?.id === rootId
        )
        return roots.length
            ? roots.some((root) => this.#reaches(root, symbolIds, document))
            : null
    }

    /**
     * Follows sheet symbols from drawing to drawing.
     * @param {Entry} root Drawing to start from.
     * @param {string[]} symbolIds Identifiers of the sheet symbols.
     * @param {Entry} document Drawing that they should reach.
     * @returns {boolean} True also where a file on the way is not open.
     */
    #reaches(root, symbolIds, document) {
        let drawing = root
        for (const id of symbolIds) {
            const symbol = EcadSheetUses.#schematic(drawing).sheetSymbols.find(
                ({ ownerIndex }) => ownerIndex === id
            )
            if (!symbol) return false

            drawing = this.#files.resolve(drawing, symbol.fileName)
            if (!drawing) return true
        }
        return drawing === document
    }

    /**
     * Returns what the file of a KiCad drawing states.
     * @param {Entry} document Document.
     * @returns {object | undefined}
     */
    static #schematic({ documentModel }) {
        return KicadExtensionResolver.nativeModel(documentModel)?.schematic
    }
}
