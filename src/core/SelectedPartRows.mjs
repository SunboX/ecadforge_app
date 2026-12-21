import { EcadDocumentType } from './ecad/EcadDocumentType.mjs'
import { EcadFormatRegistry } from './ecad/EcadFormatRegistry.mjs'

/**
 * Finds the rows of one part in the open documents. A board and its sheets are
 * documents of their own whose ids never match, so the reference connects them.
 */
export class SelectedPartRows {
    /**
     * Finds the footprint of a part and every drawing of its symbol.
     * @param {object[]} documentModels Open documents, the active one first.
     * @param {string} key Selected component key.
     * @returns {{ reference: string, source: object | null, board: { documentModel: object, elements: object[], source: object | null, component: object } | null, drawings: { documentModel: object, elements: object[], source: object, component: object }[] } | null} Rows of the part, or null when no document holds CircuitJSON.
     */
    static find(documentModels, key) {
        const documents = documentModels
            .filter((documentModel) =>
                EcadFormatRegistry.isCircuitJsonDocument(documentModel)
            )
            .map((documentModel) => ({
                documentModel,
                elements:
                    EcadFormatRegistry.circuitJsonElementsForDocument(
                        documentModel
                    )
            }))
        if (!documents.length) return null

        const board = SelectedPartRows.#board(documents, key)
        const reference = SelectedPartRows.#text(board?.source?.name) || key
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
                SelectedPartRows.#anySource(documents, key),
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
        const hints = Array.isArray(port?.port_hints) ? port.port_hints : []
        return SelectedPartRows.#text(port?.pin_number ?? hints[0]).replace(
            /^pin(?=\d+$)/iu,
            ''
        )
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
     * Tells whether the pads of a board are only counted through. Numbers of
     * pins start again with every part, so numbers that rise over all of them
     * stand for names that nobody read.
     * @param {object[]} elements All rows of the board.
     * @returns {boolean}
     */
    static hasCountedPads(elements) {
        const pads = elements.filter((element) =>
            SelectedPartRows.isPad(element)
        )
        const parts = new Set(pads.map((pad) => pad.pcb_component_id))
        const numbers = pads.map((pad) =>
            Number(SelectedPartRows.pinNumber(pad))
        )
        return (
            parts.size > 1 &&
            numbers.every(
                (number, index) => number > (index ? numbers[index - 1] : 0)
            )
        )
    }

    /**
     * Finds the footprint of the part, in the active document first.
     * @param {{ documentModel: object, elements: object[] }[]} documents Open documents.
     * @param {string} key Selected component key.
     * @returns {{ documentModel: object, elements: object[], source: object | null, component: object } | null}
     */
    static #board(documents, key) {
        for (const { documentModel, elements } of documents) {
            const sources = SelectedPartRows.#sources(elements)
            const ids = SelectedPartRows.#matchingIds(sources.values(), key)
            const component = elements.find(
                (element) =>
                    element?.type === 'pcb_component' &&
                    (ids.has(element.source_component_id) ||
                        SelectedPartRows.#isNamed(element, key, [
                            'pcb_component_id',
                            'name'
                        ]))
            )
            if (!component) continue
            return {
                documentModel,
                elements,
                source: sources.get(component.source_component_id) || null,
                component
            }
        }
        return null
    }

    /**
     * Finds the drawings of the symbol. A part may have several units, also on
     * several sheets, while other projects and backups use the same reference.
     * The sheet nearest to the board decides which symbol it is.
     * @param {{ documentModel: object, elements: object[] }[]} documents Open documents.
     * @param {{ documentModel: object, source: object | null } | null} board Footprint of the part.
     * @param {string} key Selected component key.
     * @param {string} reference Reference of the part.
     * @returns {{ documentModel: object, elements: object[], source: object, component: object }[]}
     */
    static #drawings(documents, board, key, reference) {
        const home = (board || documents[0]).documentModel
        const sheets = documents
            .filter(
                ({ documentModel }) =>
                    documentModel === home ||
                    !EcadDocumentType.isLibrary(documentModel)
            )
            .map((document) => ({
                units: SelectedPartRows.#units(
                    document,
                    document.documentModel === board?.documentModel
                        ? board.source?.source_component_id
                        : '',
                    board ? reference : key
                ),
                rank: SelectedPartRows.#rank(home, document.documentModel)
            }))
            .filter(({ units }) => units.length)
            .map((sheet) => ({
                ...sheet,
                rank: [
                    ...sheet.rank,
                    SelectedPartRows.#hasSameValue(sheet.units[0], board)
                        ? 0
                        : 1
                ]
            }))
            .sort((left, right) =>
                SelectedPartRows.#compareRanks(left.rank, right.rank)
            )
        if (!sheets.length) return []

        const [nearest, ...others] = sheets
        const drawings = SelectedPartRows.#distinctUnits(nearest.units)
        const pads = SelectedPartRows.#pads(board)
        for (const { units, rank } of others) {
            // Sheets of another folder tree belong to another project.
            const isBeside = rank
                .slice(0, 3)
                .every((value, index) => value === nearest.rank[index])
            if (!isBeside) continue
            for (const unit of units) {
                if (SelectedPartRows.#isFurtherUnit(drawings, unit, pads)) {
                    drawings.push(unit)
                }
            }
        }
        return drawings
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
     * Leaves out units that repeat the pins of an earlier one.
     * @param {object[]} units Units of one document.
     * @returns {object[]}
     */
    static #distinctUnits(units) {
        const drawn = new Set()
        return units.filter((unit) => {
            const pins = SelectedPartRows.#pins(unit)
            const isNew = !pins.length || pins.some((pin) => !drawn.has(pin))
            pins.forEach((pin) => drawn.add(pin))
            return isNew
        })
    }

    /**
     * Tells whether a unit on another sheet belongs to the part. It then has
     * the same symbol and brings pins of its own, for which the footprint has
     * pads. Another part or an older copy of the sheet has another symbol,
     * repeats the pins, or numbers them differently.
     * @param {object[]} drawings Units found so far.
     * @param {object} unit Unit of another sheet.
     * @param {Set<string>} pads Numbers of the pads.
     * @returns {boolean}
     */
    static #isFurtherUnit(drawings, unit, pads) {
        const [first] = drawings
        if (
            SelectedPartRows.#text(unit.source.manufacturer_part_number) !==
            SelectedPartRows.#text(first.source.manufacturer_part_number)
        ) {
            return false
        }
        const drawn = new Set(
            drawings.flatMap((drawing) => SelectedPartRows.#pins(drawing))
        )
        const pins = SelectedPartRows.#pins(unit)
        const added = pins.filter((pin) => !drawn.has(pin))
        const isPadNamed = [...drawn].some((pin) => pads.has(pin))
        return (
            added.some((pin) => !isPadNamed || pads.has(pin)) &&
            (added.length === pins.length ||
                SelectedPartRows.#hasSameValue(unit, first))
        )
    }

    /**
     * Returns the numbers of the pads that the footprint has, as far as the
     * board states them.
     * @param {{ elements: object[], component: object } | null} board Footprint of the part.
     * @returns {Set<string>}
     */
    static #pads(board) {
        if (!board || SelectedPartRows.hasCountedPads(board.elements)) {
            return new Set()
        }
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
     * Returns the numbers of the pins that a unit draws, or their names where
     * they have no number.
     * @param {{ elements: object[], component: object }} unit Drawn unit.
     * @returns {string[]}
     */
    static #pins({ elements, component }) {
        const ports = new Map()
        const drawn = []
        for (const element of elements) {
            if (element?.type === 'source_port') {
                ports.set(element.source_port_id, element)
            } else if (
                element?.type === 'schematic_port' &&
                SelectedPartRows.isOwned(element, component)
            ) {
                drawn.push(element)
            }
        }
        return drawn
            .map((port) => ports.get(port.source_port_id) || port)
            .map(
                (port) =>
                    SelectedPartRows.pinNumber(port) ||
                    'name:' + SelectedPartRows.#text(port.name)
            )
    }

    /**
     * Tells whether a row draws a part of a schematic component or symbol.
     * @param {object} element Candidate row.
     * @param {object} component Schematic component or symbol.
     * @returns {boolean}
     */
    static isOwned(element, component) {
        return ['schematic_component_id', 'schematic_symbol_id'].some(
            (field) =>
                Boolean(component[field]) &&
                element?.[field] === component[field]
        )
    }

    /**
     * Ranks a document by its nearness to the board: the document of the
     * board itself, its format, and its place in the folders.
     * @param {object} home Document of the board.
     * @param {object} documentModel Candidate document.
     * @returns {number[]}
     */
    static #rank(home, documentModel) {
        const from = SelectedPartRows.#path(home)
        const to = SelectedPartRows.#path(documentModel)
        const isApart = from.folders.findIndex(
            (folder, index) => folder !== to.folders[index]
        )
        const shared = isApart < 0 ? from.folders.length : isApart
        const format = (candidate) =>
            EcadFormatRegistry.sourceFormatForDocument(candidate)
        return [
            home === documentModel ? 0 : 1,
            format(home) === format(documentModel) ? 0 : 1,
            from.folders.length - shared,
            to.folders.length - shared,
            from.name === to.name ? 0 : 1
        ]
    }

    /**
     * Splits the path of a document into its folders and its bare name.
     * @param {object} documentModel Open document.
     * @returns {{ folders: string[], name: string }}
     */
    static #path(documentModel) {
        const steps = EcadDocumentType.fileName(documentModel)
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)
        const name = steps.pop() || ''
        return { folders: steps, name: name.replace(/\.[^.]*$/u, '') }
    }

    /**
     * Compares two ranks, the first difference decides.
     * @param {number[]} left Left rank.
     * @param {number[]} right Right rank.
     * @returns {number}
     */
    static #compareRanks(left, right) {
        const index = left.findIndex((value, at) => value !== right[at])
        return index < 0 ? 0 : left[index] - right[index]
    }

    /**
     * Tells whether two finds of a part state the same value.
     * @param {{ source: object | null }} left First find.
     * @param {{ source: object | null } | null} right Second find.
     * @returns {boolean}
     */
    static #hasSameValue(left, right) {
        return (
            SelectedPartRows.#text(left.source?.display_value) ===
            SelectedPartRows.#text(right?.source?.display_value)
        )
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
