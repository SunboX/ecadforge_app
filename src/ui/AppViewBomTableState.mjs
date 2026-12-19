import { EcadBomRowSorter } from '../core/ecad/EcadBomRowSorter.mjs'

/**
 * Keeps the BOM search query and sort order of each document across the
 * re-renders of the BOM panel.
 */
export class AppViewBomTableState {
    /** @type {Map<string, string>} */
    #queries = new Map()

    /** @type {Map<string, { column: string, direction: 'asc' | 'desc' }>} */
    #sorts = new Map()

    /**
     * Returns the search query of one document.
     * @param {string} documentId Document id.
     * @returns {string}
     */
    query(documentId) {
        return this.#queries.get(String(documentId || '')) || ''
    }

    /**
     * Remembers or clears the search query of one document.
     * @param {string} documentId Document id.
     * @param {unknown} rawQuery Search query.
     * @returns {void}
     */
    setQuery(documentId, rawQuery) {
        const key = String(documentId || '')
        const query = String(rawQuery || '')
        if (query) {
            this.#queries.set(key, query)
            return
        }
        this.#queries.delete(key)
    }

    /**
     * Returns the sort order of one document.
     * @param {string} documentId Document id.
     * @returns {{ column: string, direction: 'asc' | 'desc' }}
     */
    sort(documentId) {
        return (
            this.#sorts.get(String(documentId || '')) ||
            EcadBomRowSorter.defaultSort
        )
    }

    /**
     * Applies a click on one column header: a new column sorts ascending,
     * the active column flips its direction.
     * @param {string} documentId Document id.
     * @param {string} column Clicked column key.
     * @returns {void}
     */
    toggleSort(documentId, column) {
        this.#sorts.set(
            String(documentId || ''),
            EcadBomRowSorter.toggleSort(this.sort(documentId), column)
        )
    }
}
