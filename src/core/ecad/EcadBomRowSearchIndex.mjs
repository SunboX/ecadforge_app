import { EcadPartSearchIndex } from './EcadPartSearchIndex.mjs'
import { EcadPartSearchText } from './EcadPartSearchText.mjs'

/**
 * Builds the lowercase search text of BOM rows from every parameter the
 * loaded document knows about the parts of a row.
 */
export class EcadBomRowSearchIndex {
    /** @type {WeakMap<object, WeakMap<object, string>>} */
    static #indexes = new WeakMap()

    /**
     * Returns the search text of each BOM row of one document.
     * @param {unknown} documentModel Loaded document.
     * @param {object[]} rows BOM rows of the document.
     * @returns {WeakMap<object, string>} Search text by row.
     */
    static resolve(documentModel, rows) {
        const cacheKey =
            documentModel && typeof documentModel === 'object'
                ? documentModel
                : null
        const cached = cacheKey && EcadBomRowSearchIndex.#indexes.get(cacheKey)
        const normalizedRows = Array.isArray(rows) ? rows : []
        if (cached && normalizedRows.every((row) => cached.has(row))) {
            return cached
        }

        const index = EcadBomRowSearchIndex.build(documentModel, normalizedRows)
        if (cacheKey) EcadBomRowSearchIndex.#indexes.set(cacheKey, index)
        return index
    }

    /**
     * Builds the search text of each BOM row.
     * @param {unknown} documentModel Loaded document.
     * @param {object[]} rows BOM rows of the document.
     * @returns {WeakMap<object, string>} Search text by row.
     */
    static build(documentModel, rows) {
        const valuesByDesignator = EcadPartSearchIndex.resolve(documentModel)
        const index = new WeakMap()
        for (const row of rows) {
            if (!row || typeof row !== 'object') continue

            const values = new Set()
            EcadPartSearchIndex.collect(row, values, true)
            for (const designator of EcadBomRowSearchIndex.#designators(row)) {
                for (const value of valuesByDesignator.get(designator) || []) {
                    values.add(value)
                }
            }
            index.set(row, [...values].join(' '))
        }
        return index
    }

    /**
     * Returns whether a search text contains every term of a query.
     * @param {string} searchText Lowercase row search text.
     * @param {unknown} query Search query, or its terms when one query is applied to many rows.
     * @returns {boolean}
     */
    static matches(searchText, query) {
        const text = String(searchText || '')
        const terms = Array.isArray(query)
            ? query
            : EcadBomRowSearchIndex.terms(query)
        return terms.every((term) => text.includes(term))
    }

    /**
     * Splits a query into lowercase terms that all have to match. A pasted
     * link or path is reduced the same way as the parameters of the parts.
     * @param {unknown} rawQuery Search query.
     * @returns {string[]}
     */
    static terms(rawQuery) {
        return String(rawQuery || '')
            .split(/\s+/u)
            .map((term) => EcadPartSearchText.normalize(term))
            .filter(Boolean)
    }

    /**
     * Resolves the designators of one BOM row.
     * @param {object} row BOM row.
     * @returns {string[]}
     */
    static #designators(row) {
        return Array.isArray(row?.designators)
            ? row.designators.map((designator) => String(designator).trim())
            : []
    }
}
