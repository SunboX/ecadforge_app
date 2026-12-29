import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { FrozenDocumentCache } from '../FrozenDocumentCache.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadPartValue } from './EcadPartValue.mjs'

/**
 * Lists what a document states about its parts, by their reference. Boards and
 * sheets state the same facts, so that parts of both can be compared.
 */
export class EcadPartFacts {
    /** @type {FrozenDocumentCache} */
    static #documents = new FrozenDocumentCache()

    /**
     * Returns the facts about all parts of a document. The units of a symbol
     * are one part, and so are parts that share a reference.
     * @param {object} documentModel Document. One without CircuitJSON states nothing.
     * @returns {Map<string, { ids: Set<string>, values: Set<string>, footprints: Set<string>, pins: Set<string> }>} Unique ids, values, names of footprints, and numbers of pins or pads. Whatever is not stated is missing.
     */
    static of(documentModel) {
        return EcadPartFacts.#documents.resolve(documentModel, () =>
            EcadPartFacts.#collect(documentModel)
        )
    }

    /**
     * Returns the number or, without one, the name of a pin or pad. Boards
     * write `pin1` where sheets write `1`.
     * @param {object | undefined} port Source port row.
     * @returns {string}
     */
    static pinNumber(port) {
        const hints = Array.isArray(port?.port_hints) ? port.port_hints : []
        return EcadPartFacts.#text(port?.pin_number ?? hints[0]).replace(
            /^pin(?=\d+$)/iu,
            ''
        )
    }

    /**
     * Collects the facts from the rows of a document.
     * @param {object} documentModel Document.
     * @returns {Map<string, { ids: Set<string>, values: Set<string>, footprints: Set<string>, pins: Set<string> }>}
     */
    static #collect(documentModel) {
        const parts = new Map()
        if (!EcadFormatRegistry.isCircuitJsonDocument(documentModel)) {
            return parts
        }

        const rows =
            EcadFormatRegistry.circuitJsonElementsForDocument(documentModel)
        const isBoard = rows.some((row) => row?.type === 'pcb_component')
        const partsById = new Map()
        for (const row of rows) {
            const reference = EcadPartFacts.#text(row?.name)
            if (row?.type !== 'source_component' || !reference) continue

            const part = parts.get(reference) || {
                ids: new Set(),
                values: new Set(),
                footprints: new Set(),
                pins: new Set()
            }
            parts.set(reference, part)
            partsById.set(row.source_component_id, part)
            EcadPartFacts.#addTexts(part, row, isBoard)
        }
        for (const row of rows) {
            const number =
                row?.type === 'source_port' && EcadPartFacts.pinNumber(row)
            if (number) {
                partsById.get(row.source_component_id)?.pins.add(number)
            }
        }
        for (const [reference, id] of EcadPartFacts.#ids(documentModel)) {
            if (id) parts.get(reference)?.ids.add(id)
        }
        return parts
    }

    /**
     * Adds the value and the footprint that a row states for its part.
     * @param {{ values: Set<string>, footprints: Set<string> }} part Facts so far.
     * @param {object} source Source component.
     * @param {boolean} isBoard Whether the document is a board.
     * @returns {void}
     */
    static #addTexts(part, source, isBoard) {
        const value = EcadPartFacts.#text(source.display_value)
        if (EcadPartValue.isStated(value)) part.values.add(value)

        // Some sheets name the symbol where the footprint should be, while
        // boards may know no other name of a part than its footprint.
        const footprint = EcadPartFacts.#text(source.footprint)
        const isSymbol =
            !isBoard &&
            footprint === EcadPartFacts.#text(source.library_reference)
        if (footprint && !isSymbol) {
            // Every program names the library in front in a way of its own.
            part.footprints.add(footprint.split(':').at(-1).toLowerCase())
        }
    }

    /**
     * Lists the unique ids of the symbols. A board names the symbol that each
     * of its footprints was made from. For a part with several units, KiCad
     * names one of them.
     * @param {object} documentModel Document.
     * @returns {[string, string][]} References with an id.
     */
    static #ids(documentModel) {
        const altium = AltiumExtensionResolver.nativeModel(documentModel)
        const kicad = KicadExtensionResolver.nativeModel(documentModel)
        const read = (components, idOf) =>
            (components || []).map((component) => [component, idOf(component)])
        return [
            ...read(altium?.schematic?.components, (part) => part.uniqueId),
            ...read(altium?.pcb?.components, (part) =>
                part.provenance?.sourceUniqueIdSegments?.at(-1)
            ),
            ...read(kicad?.schematic?.components, (part) =>
                part.ownerIndex?.toLowerCase()
            ),
            ...read(kicad?.pcb?.components, (part) =>
                part.symbolPath?.split('/').at(-1)
            )
        ].map(([component, id]) => [
            EcadPartFacts.#text(component.designator),
            EcadPartFacts.#text(id)
        ])
    }

    /**
     * Converts an optional field to trimmed text.
     * @param {unknown} value Field.
     * @returns {string}
     */
    static #text(value) {
        return String(value ?? '').trim()
    }
}
