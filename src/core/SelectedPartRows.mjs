import { CircuitJsonPcbPrimitiveBuilder } from 'circuitjson-toolkit/extensions'
import { EcadDesignMatch } from './ecad/EcadDesignMatch.mjs'
import { EcadDocumentDistance } from './ecad/EcadDocumentDistance.mjs'
import { EcadDocumentType } from './ecad/EcadDocumentType.mjs'
import { EcadFormatRegistry } from './ecad/EcadFormatRegistry.mjs'
import { EcadPartFacts } from './ecad/EcadPartFacts.mjs'
import { EcadSymbolIds } from './ecad/EcadSymbolIds.mjs'
import { SelectedPartUnits } from './SelectedPartUnits.mjs'

/** @typedef {import('./SelectedPartUnits.mjs').DrawnUnit} DrawnUnit */

/**
 * An open document that holds CircuitJSON.
 * @typedef {{ documentModel: object, elements: object[], isDropped: boolean }} OpenDocument
 */

/**
 * A footprint on a board, with the id of the symbol that it was placed for.
 * @typedef {{ documentModel: object, elements: object[], source: object | null, component: object, reference: string, symbolId: string }} PlacedPart
 */

/**
 * A sheet that draws a part.
 * @typedef {{ units: DrawnUnit[], rank: number[], isLeftover: boolean }} PartSheet
 */

/**
 * Finds the rows of one part in the open documents. A board and its sheets are
 * documents of their own whose ids never match, so the reference connects them,
 * unless it clearly names another part in one of them. Where no sheet has the
 * reference, the board still names the symbol that the part was placed for.
 */
export class SelectedPartRows {
    /**
     * Finds the footprint of a part and every drawing of its symbol.
     * @param {object[]} documentModels Open documents, the active one first.
     * @param {string} key Selected component key.
     * @param {Set<object>} [dropped] Sheets that their design shows no more.
     * @returns {{ reference: string, source: object | null, board: { documentModel: object, elements: object[], source: object | null, component: object } | null, drawings: { documentModel: object, elements: object[], source: object, component: object }[] } | null} Rows of the part, or null when no document holds CircuitJSON.
     */
    static find(documentModels, key, dropped = new Set()) {
        const documents = documentModels
            .filter((documentModel) =>
                EcadFormatRegistry.isCircuitJsonDocument(documentModel)
            )
            .map((documentModel) => ({
                documentModel,
                elements:
                    EcadFormatRegistry.circuitJsonElementsForDocument(
                        documentModel
                    ),
                isDropped: dropped.has(documentModel)
            }))
        if (!documents.length) return null

        const board = SelectedPartRows.#board(documents, key)
        const reference =
            SelectedPartRows.#text(board?.source?.name) ||
            board?.reference ||
            key
        const drawings = SelectedPartRows.#drawings(
            documents,
            board,
            key,
            reference
        )
        return {
            reference,
            source:
                board?.source ||
                drawings[0]?.source ||
                SelectedPartRows.#anySource(documents, reference),
            board,
            drawings
        }
    }

    /**
     * Returns the number or, without one, the name of a pin or pad. Boards
     * write `pin1` where sheets write `1`.
     * @param {object | undefined} port Source port row.
     * @returns {string}
     */
    static pinNumber(port) {
        return EcadPartFacts.pinNumber(port)
    }

    /**
     * Tells whether a row is a pad with copper.
     * @param {object | undefined} element Candidate row.
     * @returns {boolean}
     */
    static isPad(element) {
        return ['pcb_smtpad', 'pcb_plated_hole'].includes(element?.type)
    }

    /**
     * Finds the footprint of the part, in the active document first. The key
     * tells parts with one reference apart, a mere reference names the first.
     * A board on which another part has the reference is passed over.
     * @param {OpenDocument[]} documents Open documents.
     * @param {string} key Selected component key.
     * @returns {PlacedPart | null}
     */
    static #board(documents, key) {
        if (!key) return null
        for (const { documentModel, elements } of documents) {
            const sources = SelectedPartRows.#sources(elements)
            const ids = SelectedPartRows.#matchingIds(sources.values(), key)
            const components = elements.filter(
                (element) => element?.type === 'pcb_component'
            )
            const names = CircuitJsonPcbPrimitiveBuilder.resolveComponentKeys(
                components,
                [...sources.values()]
            )
            const exact = names.findIndex((name) => name.key === key)
            const position =
                exact >= 0
                    ? exact
                    : components.findIndex(
                          (element) =>
                              ids.has(element.source_component_id) ||
                              SelectedPartRows.#isNamed(element, key, [
                                  'pcb_component_id',
                                  'name'
                              ])
                      )
            const reference = names[position]?.reference
            if (
                position < 0 ||
                SelectedPartRows.#isOtherPart(
                    documents,
                    documentModel,
                    documents[0],
                    reference
                )
            ) {
                continue
            }
            const component = components[position]
            const placed = EcadSymbolIds.placed(documentModel)[position]
            return {
                documentModel,
                elements,
                source: sources.get(component.source_component_id) || null,
                component,
                reference,
                symbolId: placed?.reference === reference ? placed.id : ''
            }
        }
        return null
    }

    /**
     * Tells whether a reference clearly names another part on a board than in
     * a second document.
     * @param {{ documentModel: object }[]} documents Open documents.
     * @param {object} board Board document.
     * @param {{ documentModel: object, isDropped: boolean }} sheet Second document.
     * @param {string} reference Reference of the part.
     * @returns {boolean}
     */
    static #isOtherPart(documents, board, sheet, reference) {
        return new EcadDesignMatch(
            board,
            sheet.documentModel,
            documents.map(({ documentModel }) => documentModel),
            sheet.isDropped
        ).isOtherPart(reference)
    }

    /**
     * Finds the drawings of the symbol. A part may have several units, also on
     * several sheets, while other projects and backups use the same reference.
     * The sheet nearest to the board decides which symbol it is.
     * @param {OpenDocument[]} documents Open documents.
     * @param {PlacedPart | null} board Footprint of the part.
     * @param {string} key Selected component key.
     * @param {string} reference Reference of the part.
     * @returns {DrawnUnit[]}
     */
    static #drawings(documents, board, key, reference) {
        const named = SelectedPartRows.#sheets(
            documents,
            board,
            board ? reference : key
        )
        const isShown = named.some(({ isLeftover }) => !isLeftover)
        const placed =
            isShown || !board?.symbolId
                ? []
                : SelectedPartRows.#sheetsOfSymbol(documents, board)
        const sheets = placed.length ? placed : named
        if (!sheets.length) return []

        const [nearest, ...others] = sheets
        const drawings = SelectedPartUnits.distinct(nearest.units, reference)
        const pads = SelectedPartRows.#pads(board)
        for (const { units, rank } of others) {
            // Sheets of another folder tree belong to another project.
            const isBeside = rank
                .slice(0, 3)
                .every((value, index) => value === nearest.rank[index])
            if (!isBeside) continue
            for (const unit of units) {
                if (SelectedPartUnits.isFurther(drawings, unit, pads)) {
                    drawings.push(unit)
                }
            }
        }
        return drawings
    }

    /**
     * Finds the sheets that draw a part under a reference, the nearest to the
     * board first. Those that clearly show another part are left out.
     * @param {OpenDocument[]} documents Open documents.
     * @param {PlacedPart | null} board Footprint of the part.
     * @param {string} name Reference or, without a board, the selected key.
     * @returns {PartSheet[]}
     */
    static #sheets(documents, board, name) {
        const home = (board || documents[0]).documentModel
        const value = SelectedPartRows.#text(board?.source?.display_value)
        const sheets = SelectedPartRows.#candidates(documents, home)
            .filter(
                (document) =>
                    !board ||
                    !SelectedPartRows.#isOtherPart(
                        documents,
                        home,
                        document,
                        name
                    )
            )
            .map((document) => ({
                units: SelectedPartRows.#units(
                    document,
                    document.documentModel === board?.documentModel
                        ? board.source?.source_component_id
                        : '',
                    name
                ),
                rank: EcadDocumentDistance.between(
                    home,
                    document.documentModel
                ),
                isLeftover: document.isDropped && document !== documents[0]
            }))
            .filter(({ units }) => units.length)
            .map((sheet) => ({
                ...sheet,
                rank: [
                    ...sheet.rank,
                    sheet.units.some(
                        (unit) => SelectedPartUnits.value(unit) === value
                    )
                        ? 0
                        : 1
                ]
            }))
            .sort((left, right) =>
                EcadDocumentDistance.compare(left.rank, right.rank)
            )

        // What was left behind may hold an old version of the same symbol.
        const current = sheets.filter(({ isLeftover }) => !isLeftover)
        return current.length ? current : sheets
    }

    /**
     * Finds the sheets that draw the symbol that the board names. They may
     * know the part under another reference: a sheet that a design shows several
     * times has that of a single use, or none that is numbered. That reference
     * then leads to the other units of the symbol.
     *
     * A copied footprint keeps the id of the part that it was copied from, so
     * the reference goes first where a sheet has it.
     * @param {OpenDocument[]} documents Open documents.
     * @param {PlacedPart} board Footprint of the part.
     * @returns {PartSheet[]} The sheet with this symbol first.
     */
    static #sheetsOfSymbol(documents, board) {
        const home = board.documentModel
        const [found] = SelectedPartRows.#candidates(documents, home)
            .map((document) => ({
                unit: SelectedPartRows.#symbol(document, board.symbolId),
                rank: [
                    document.isDropped ? 1 : 0,
                    ...EcadDocumentDistance.between(
                        home,
                        document.documentModel
                    )
                ]
            }))
            .filter(({ unit }) => unit)
            .sort((left, right) =>
                EcadDocumentDistance.compare(left.rank, right.rank)
            )
        if (!found) return []

        const { unit, rank } = found
        const [isDropped, ...distance] = rank
        const name = SelectedPartRows.#text(unit.source.name)
        const isNamed = SelectedPartUnits.isNumbered(name)
        return [
            {
                units: isNamed
                    ? SelectedPartRows.#units(unit, '', name)
                    : [unit],
                rank: distance,
                isLeftover: Boolean(isDropped)
            },
            // What this sheet draws comes again here, but adds nothing.
            ...(isNamed && !isDropped
                ? SelectedPartRows.#sheets(documents, board, name)
                : [])
        ]
    }

    /**
     * Finds the drawing of a symbol on a sheet.
     * @param {OpenDocument} document Open document.
     * @param {string} id Id of the symbol.
     * @returns {DrawnUnit | null}
     */
    static #symbol({ documentModel, elements }, id) {
        const symbols = EcadSymbolIds.drawn(documentModel)
        const position = symbols.findIndex((symbol) => symbol.id === id)
        const component = elements.filter(
            (element) => element?.type === 'schematic_component'
        )[position]
        const source = SelectedPartRows.#sources(elements).get(
            component?.source_component_id
        )
        return source &&
            SelectedPartRows.#text(source.name) === symbols[position].reference
            ? { documentModel, elements, source, component }
            : null
    }

    /**
     * Lists the documents that may draw a part. A library shows no part of a
     * design, unless it is the shown document itself.
     * @param {OpenDocument[]} documents Open documents.
     * @param {object} home Document of the board or, without one, the shown document.
     * @returns {OpenDocument[]}
     */
    static #candidates(documents, home) {
        return documents.filter(
            ({ documentModel }) =>
                documentModel === home ||
                !EcadDocumentType.isLibrary(documentModel)
        )
    }

    /**
     * Collects the units of the part that one document draws.
     * @param {{ documentModel: object, elements: object[] }} document Open document.
     * @param {string | undefined} sourceId Known source component of the part.
     * @param {string} key Reference or selected key.
     * @returns {{ documentModel: object, elements: object[], source: object, component: object }[]}
     */
    static #units({ documentModel, elements }, sourceId, key) {
        const sources = SelectedPartRows.#sources(elements)
        const ids = sourceId
            ? new Set([sourceId])
            : SelectedPartRows.#matchingIds(sources.values(), key)
        const find = (type) =>
            elements.filter(
                (element) =>
                    element?.type === type &&
                    (ids.has(element.source_component_id) ||
                        SelectedPartRows.#isNamed(element, key, [type + '_id']))
            )
        const placed = find('schematic_component')
        const components = placed.length ? placed : find('schematic_symbol')
        return components.map((component) => ({
            documentModel,
            elements,
            source: sources.get(component.source_component_id) || {},
            component
        }))
    }

    /**
     * Returns the numbers of the pads that the footprint has.
     * @param {{ elements: object[], component: object } | null} board Footprint of the part.
     * @returns {Set<string>}
     */
    static #pads(board) {
        if (!board) return new Set()
        const { elements, component } = board
        const ports = new Set(
            elements
                .filter(
                    (element) =>
                        element?.type === 'pcb_port' &&
                        element.pcb_component_id === component.pcb_component_id
                )
                .map((port) => port.source_port_id)
        )
        return new Set(
            elements
                .filter(
                    (element) =>
                        element?.type === 'source_port' &&
                        ports.has(element.source_port_id)
                )
                .map((port) => SelectedPartRows.pinNumber(port))
        )
    }

    /**
     * Tells whether a row draws a part of a schematic component or symbol.
     * @param {object} element Candidate row.
     * @param {object} component Schematic component or symbol.
     * @returns {boolean}
     */
    static isOwned(element, component) {
        return SelectedPartUnits.isOwned(element, component)
    }

    /**
     * Finds a part that no document draws or places, as in a bare BOM.
     * @param {{ elements: object[] }[]} documents Open documents.
     * @param {string} key Selected component key.
     * @returns {object | null}
     */
    static #anySource(documents, key) {
        for (const { elements } of documents) {
            const sources = SelectedPartRows.#sources(elements)
            const [id] = SelectedPartRows.#matchingIds(sources.values(), key)
            if (id) return sources.get(id)
        }
        return null
    }

    /**
     * Indexes the source components of one document by id.
     * @param {object[]} elements CircuitJSON rows.
     * @returns {Map<string, object>}
     */
    static #sources(elements) {
        return new Map(
            elements
                .filter((element) => element?.type === 'source_component')
                .map((element) => [element.source_component_id, element])
        )
    }

    /**
     * Returns the ids of the source components with a name or an id.
     * @param {Iterable<object>} sources Source components.
     * @param {string} key Selected component key.
     * @returns {Set<string>}
     */
    static #matchingIds(sources, key) {
        return new Set(
            [...sources]
                .filter((source) =>
                    SelectedPartRows.#isNamed(source, key, [
                        'name',
                        'display_name',
                        'source_component_id'
                    ])
                )
                .map((source) => source.source_component_id)
        )
    }

    /**
     * Tells whether one of the fields of a row holds the selected key.
     * @param {object} element Candidate row.
     * @param {string} key Selected component key.
     * @param {string[]} fields Fields that name the row.
     * @returns {boolean}
     */
    static #isNamed(element, key, fields) {
        return (
            key !== '' &&
            fields.some(
                (field) => SelectedPartRows.#text(element?.[field]) === key
            )
        )
    }

    /**
     * Converts an optional value to trimmed text.
     * @param {unknown} value Candidate value.
     * @returns {string}
     */
    static #text(value) {
        return String(value ?? '').trim()
    }
}
