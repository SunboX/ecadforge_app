import { EcadPartSearchIndex } from './EcadPartSearchIndex.mjs'
import { EcadPartSearchMatcher } from './EcadPartSearchMatcher.mjs'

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
            const designators = EcadBomRowSearchIndex.#designators(row)
            for (const designator of designators) {
                for (const value of valuesByDesignator.get(designator) || []) {
                    values.add(value)
                }
            }
            index.set(
                row,
                EcadPartSearchMatcher.compose(
                    [...designators, row.value || row.comment],
                    values
                )
            )
        }
        return index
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
