import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'

/** Nested levels followed while collecting the parameters of one part. */
const MAX_DEPTH = 4

/** Longer strings are payloads such as embedded data, not parameters. */
const MAX_TEXT_LENGTH = 200

/**
 * Keys that identify records instead of describing parts. Their values are
 * generated ids and would match unrelated rows.
 */
const IDENTIFIER_KEY_PATTERN =
    /(?:^|_)id$|Ids?$|UniqueId|Index$|uuid|^type$|^componentIcon$/u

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
        const partsByDesignator =
            EcadBomRowSearchIndex.#partsByDesignator(documentModel)
        const index = new WeakMap()
        for (const row of rows) {
            if (!row || typeof row !== 'object') continue

            const values = new Set()
            EcadBomRowSearchIndex.#collect(row, values, true, 0)
            for (const designator of EcadBomRowSearchIndex.#designators(row)) {
                for (const part of partsByDesignator.get(designator) || []) {
                    EcadBomRowSearchIndex.#collect(
                        part.record,
                        values,
                        part.includeNumbers,
                        0
                    )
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
     * Splits a query into lowercase terms that all have to match.
     * @param {unknown} rawQuery Search query.
     * @returns {string[]}
     */
    static terms(rawQuery) {
        return String(rawQuery || '')
            .toLowerCase()
            .split(/\s+/u)
            .filter(Boolean)
    }

    /**
     * Groups every record that describes a part by its designator: canonical
     * source components, the projected component rows, and the components
     * of retained native models.
     * @param {unknown} documentModel Loaded document.
     * @returns {Map<string, { record: object, includeNumbers: boolean }[]>}
     */
    static #partsByDesignator(documentModel) {
        const parts = new Map()

        // Source components carry electrical parameters, some as numbers.
        for (const element of EcadFormatRegistry.circuitJsonElementsForDocument(
            documentModel
        )) {
            if (element?.type !== 'source_component') continue
            EcadBomRowSearchIndex.#addPart(
                parts,
                element.name ||
                    element.reference ||
                    element.designator ||
                    element.source_component_id,
                element,
                true
            )
        }
        // Placement records also hold coordinates, so only their text counts.
        for (const component of [
            ...EcadDocumentComponents.resolve(documentModel),
            ...EcadBomRowSearchIndex.#nativeComponents(documentModel)
        ]) {
            EcadBomRowSearchIndex.#addPart(
                parts,
                component?.designator ||
                    component?.reference ||
                    component?.refdes ||
                    component?.name,
                component,
                false
            )
        }
        return parts
    }

    /**
     * Files one part record under its designator.
     * @param {Map<string, { record: object, includeNumbers: boolean }[]>} parts Part records by designator.
     * @param {unknown} rawDesignator Designator of the record.
     * @param {object} record Part record.
     * @param {boolean} includeNumbers Whether numeric values are parameters.
     * @returns {void}
     */
    static #addPart(parts, rawDesignator, record, includeNumbers) {
        const designator = String(rawDesignator || '').trim()
        if (!designator) return
        if (!parts.has(designator)) parts.set(designator, [])
        parts.get(designator).push({ record, includeNumbers })
    }

    /**
     * Returns the components of every native model retained as an extension.
     * @param {unknown} documentModel Loaded document.
     * @returns {object[]}
     */
    static #nativeComponents(documentModel) {
        const extensions = documentModel?.extensions
        if (!extensions || typeof extensions !== 'object') return []

        return Object.values(extensions).flatMap((extension) => {
            const native = extension?.native
            return [native?.schematic?.components, native?.pcb?.components]
                .filter(Array.isArray)
                .flat()
        })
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

    /**
     * Collects the lowercase parameter values of one record.
     * @param {unknown} value Record, list or scalar value.
     * @param {Set<string>} values Collected values.
     * @param {boolean} includeNumbers Whether numeric values are parameters.
     * @param {number} depth Current nesting level.
     * @returns {void}
     */
    static #collect(value, values, includeNumbers, depth) {
        if (typeof value === 'string') {
            const text = value.trim().toLowerCase()
            if (text && text.length <= MAX_TEXT_LENGTH) values.add(text)
            return
        }
        if (typeof value === 'number') {
            if (includeNumbers && Number.isFinite(value)) {
                values.add(String(value))
            }
            return
        }
        if (!value || typeof value !== 'object' || depth >= MAX_DEPTH) return

        if (Array.isArray(value)) {
            for (const item of value) {
                EcadBomRowSearchIndex.#collect(
                    item,
                    values,
                    includeNumbers,
                    depth + 1
                )
            }
            return
        }
        for (const [key, item] of Object.entries(value)) {
            if (IDENTIFIER_KEY_PATTERN.test(key)) continue
            EcadBomRowSearchIndex.#collect(
                item,
                values,
                includeNumbers,
                depth + 1
            )
        }
    }
}
