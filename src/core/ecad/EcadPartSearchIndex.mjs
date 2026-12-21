import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadPartSearchText } from './EcadPartSearchText.mjs'

/** Nested levels followed while collecting the parameters of one part. */
const MAX_DEPTH = 4

/** Longer strings are payloads such as embedded data, not parameters. */
const MAX_TEXT_LENGTH = 200

/**
 * Keys that identify records instead of describing parts. Their values are
 * generated ids, or name the tool that drew a library footprint, and would
 * match unrelated rows.
 */
const IDENTIFIER_KEY_PATTERN =
    /(?:^|_)id$|Ids?$|UniqueId|Index$|uuid|^type$|^componentIcon$|^KiLib_Generator$/u

/**
 * Collects the lowercase values of every parameter a loaded document knows
 * about its parts, by designator.
 */
export class EcadPartSearchIndex {
    /** @type {WeakMap<object, Map<string, Set<string>>>} */
    static #indexes = new WeakMap()

    /**
     * Returns the parameter values of each part of one document.
     * @param {unknown} documentModel Loaded document.
     * @returns {Map<string, Set<string>>} Lowercase values by designator.
     */
    static resolve(documentModel) {
        if (!documentModel || typeof documentModel !== 'object') {
            return new Map()
        }

        const cached = EcadPartSearchIndex.#indexes.get(documentModel)
        if (cached) return cached

        const index = EcadPartSearchIndex.build(documentModel)
        EcadPartSearchIndex.#indexes.set(documentModel, index)
        return index
    }

    /**
     * Builds the parameter values of each part of one document.
     * @param {unknown} documentModel Loaded document.
     * @returns {Map<string, Set<string>>} Lowercase values by designator.
     */
    static build(documentModel) {
        const index = new Map()
        for (const [
            designator,
            parts
        ] of EcadPartSearchIndex.#partsByDesignator(documentModel)) {
            const values = new Set()
            for (const part of parts) {
                EcadPartSearchIndex.collect(
                    part.record,
                    values,
                    part.includeNumbers
                )
            }
            index.set(designator, values)
        }
        return index
    }

    /**
     * Adds the lowercase parameter values of one record to a set.
     * @param {unknown} record Record, list or scalar value.
     * @param {Set<string>} values Collected values.
     * @param {boolean} includeNumbers Whether numeric values are parameters.
     * @returns {void}
     */
    static collect(record, values, includeNumbers) {
        EcadPartSearchIndex.#collect(record, values, includeNumbers, 0)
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
            EcadPartSearchIndex.#addPart(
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
            ...EcadPartSearchIndex.#nativeComponents(documentModel)
        ]) {
            EcadPartSearchIndex.#addPart(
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
     * Collects the lowercase parameter values of one record.
     * @param {unknown} value Record, list or scalar value.
     * @param {Set<string>} values Collected values.
     * @param {boolean} includeNumbers Whether numeric values are parameters.
     * @param {number} depth Current nesting level.
     * @returns {void}
     */
    static #collect(value, values, includeNumbers, depth) {
        if (typeof value === 'string') {
            if (value.trim().length > MAX_TEXT_LENGTH) return
            const text = EcadPartSearchText.normalize(value)
            if (text) values.add(text)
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
                EcadPartSearchIndex.#collect(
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
            EcadPartSearchIndex.#collect(
                item,
                values,
                includeNumbers,
                depth + 1
            )
        }
    }
}
