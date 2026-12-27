import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { KicadSheetPath } from '../KicadSheetPath.mjs'
import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'

/** @typedef {{id: string, documentModel: object, opening?: number}} Entry */
/** @typedef {{entry: Entry, children: SheetNode[], path: string[], selected: boolean}} SheetNode */

/** Resolves KiCad sheet symbols within one opening of a project. */
export class KicadSheetNavigation {
    /**
     * @param {object} snapshot Current viewer state.
     * @param {string} sheetFile File field of the clicked sheet.
     * @returns {string} Session document id, or empty when unavailable.
     */
    static documentId(snapshot, sheetFile) {
        const documents = snapshot?.documents || []
        const parent = documents.find(
            ({ id }) => id === snapshot.activeDocumentId
        )
        if (!parent || snapshot.activeView !== 'schematic') return ''
        return (
            this.#resolve(this.#index(documents), parent, sheetFile)?.id || ''
        )
    }

    /**
     * @param {Entry[]} documents Available documents.
     * @returns {Map} Files grouped by opening and case-folded full path.
     */
    static #index(documents) {
        const openings = new Map()
        for (const entry of documents) {
            if (!openings.has(entry.opening))
                openings.set(entry.opening, new Map())
            const files = openings.get(entry.opening)
            const name = EcadDocumentType.fileName(
                entry.documentModel
            ).replaceAll('\\', '/')
            const key = name.toLowerCase()
            if (!files.has(key)) files.set(key, [])
            files.get(key).push({ name, entry })
        }
        return openings
    }

    /**
     * Prefer an exact spelling. Ambiguous names must never open the wrong drawing.
     * @param {Map} index Files by opening.
     * @param {Entry} parent Drawing containing the symbol.
     * @param {string} sheetFile Referenced file.
     * @returns {Entry | null} Unambiguous target other than the drawing itself.
     */
    static #resolve(index, parent, sheetFile) {
        const native = KicadExtensionResolver.nativeModel(parent.documentModel)
        const path = KicadSheetPath.resolve(
            EcadDocumentType.fileName(parent.documentModel),
            sheetFile,
            native?.schematic?.sheet?.projectFileName
        )
        if (!path) return null
        const candidates =
            index.get(parent.opening).get(path.toLowerCase()) || []
        const exact = candidates.filter(({ name }) => name === path)
        const matches = exact.length ? exact : candidates
        return matches.length === 1 && matches[0].entry.id !== parent.id
            ? matches[0].entry
            : null
    }

    /**
     * Build the forest in drawing order, independently of load order. Each
     * parent gets its own occurrence of a shared sheet, with a single selected
     * occurrence even when the session was opened by a direct file link.
     * @param {object} snapshot Viewer state.
     * @param {Entry[]} documents Visible drawings.
     * @param {string[]} [preferred] Path through shared sheets, if known.
     * @returns {SheetNode[]} Project roots with their linked sheets.
     */
    static tree(snapshot, documents, preferred = []) {
        const index = this.#index(documents)
        const children = new Map()
        const linked = new Set()
        for (const entry of documents) {
            const targets = new Map()
            const native = KicadExtensionResolver.nativeModel(
                entry.documentModel
            )
            for (const symbol of native?.schematic?.sheetSymbols || []) {
                const child = this.#resolve(index, entry, symbol.fileName)
                if (child) {
                    targets.set(child.id, child)
                    linked.add(child.id)
                }
            }
            children.set(entry.id, [...targets.values()])
        }

        const visited = new Set()
        const roots = []
        let selected = null
        // Bound path expansion in malformed or highly interconnected inputs.
        // Every unseen document still gets a row, as does the requested path.
        let repeats = Math.max(512, documents.length * 2)
        /**
         * @param {Entry} entry Drawing to add.
         * @param {string[]} ancestors Open branch, used to cut circular links.
         * @param {boolean} followsPath Whether its parent is on the chosen route.
         * @returns {SheetNode | null} Tree position if reachable.
         */
        const visit = (entry, ancestors, followsPath) => {
            if (ancestors.includes(entry.id) || ancestors.length >= 512)
                return null
            const preferredHere =
                followsPath && preferred[ancestors.length] === entry.id
            if (visited.has(entry.id) && !preferredHere && repeats-- <= 0)
                return null
            visited.add(entry.id)
            const path = [...ancestors, entry.id]
            const node = { entry, path, selected: false, children: [] }
            if (
                entry.id === snapshot.activeDocumentId &&
                (!selected || preferredHere)
            ) {
                selected = node
            }
            for (const target of children.get(entry.id)) {
                const child = visit(target, path, preferredHere)
                if (child) node.children.push(child)
            }
            return node
        }
        for (const entry of documents) {
            if (!linked.has(entry.id)) roots.push(visit(entry, [], true))
        }
        // Components consisting only of a cycle have no natural root.
        for (const entry of documents) {
            if (!visited.has(entry.id)) roots.push(visit(entry, [], true))
        }
        if (selected) selected.selected = true
        return roots
    }
}
