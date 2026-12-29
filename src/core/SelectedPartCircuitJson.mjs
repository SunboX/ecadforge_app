import { CircuitJsonDocument } from 'circuitjson-toolkit'
import { SelectedPartBoard } from './SelectedPartBoard.mjs'
import { SelectedPartBoardRows } from './SelectedPartBoardRows.mjs'
import { SelectedPartReferenceRows } from './SelectedPartReferenceRows.mjs'
import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'
import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Free space between units of a part from different sheets, in millimeters. */
const UNIT_GAP = 5.08

/**
 * Joins the rows of one part from the board and the sheets into a CircuitJSON
 * document of its own. All rows stay as the documents state them, only their
 * ids are brought together.
 */
export class SelectedPartCircuitJson {
    /**
     * Builds the document of a part.
     * @param {{ reference: string, source: object | null, board: object | null, drawings: object[] }} part Rows found in the open documents.
     * @param {string} partName Export artifact name.
     * @returns {object[]}
     */
    static build(part, partName) {
        const sourceId =
            part.source?.source_component_id || 'selected_part_source_component'
        const board = part.board
            ? SelectedPartBoard.stated(
                  SelectedPartBoardRows.collect(part.board),
                  part.board.elements
              )
            : []
        const sheets = SelectedPartCircuitJson.#sheets(part, board)
        const drawn = SelectedPartCircuitJson.#joinPorts(
            sheets.flatMap((sheet) => sheet.rows),
            board
        )
        const model = [
            SelectedPartCircuitJson.#project(part, partName),
            SelectedPartCircuitJson.#source(part, sourceId),
            ...drawn
        ].map((row) =>
            'source_component_id' in row
                ? { ...row, source_component_id: sourceId }
                : row
        )

        const result = SelectedPartCircuitJson.#withoutForeignIds(model)
        CircuitJsonDocument.assertModel(result)
        return result
    }

    /**
     * Tells whether the rows hold a drawing of the symbol.
     * @param {object[]} model Rows of the part.
     * @returns {boolean}
     */
    static hasSymbol(model) {
        return model.some(
            (row) =>
                /^schematic_/u.test(row.type) &&
                !['schematic_component', 'schematic_symbol'].includes(row.type)
        )
    }

    /**
     * Tells whether the symbol shows pictures. Their files are assets of the
     * document and no rows of the part.
     * @param {object[]} model Rows of the part.
     * @returns {boolean}
     */
    static hasPictures(model) {
        return model.some((row) => row.type === 'schematic_image')
    }

    /**
     * Lists the pins of the symbol whose rows state no number.
     * @param {object[]} model Rows of the part.
     * @returns {string[]} Names of the pins.
     */
    static pinsWithoutNumber(model) {
        return SelectedPartCircuitJson.#drawnPins(model)
            .filter((row) => !SelectedPartRows.pinNumber(row))
            .map((row) => row.name || '?')
    }

    /**
     * Compares the pins of the symbol with the pads of the footprint. A symbol
     * may draw several pins with the number of one pad.
     * @param {object[]} model Rows of the part.
     * @returns {{ missing: string[], isApart: boolean, hasPadNumbers: boolean }} Numbers or names of the pins that no pad belongs to, whether that is so for every pin, and whether any pad has a number.
     */
    static pinsWithoutPad(model) {
        const placed = new Set(
            model
                .filter((row) => row.type === 'pcb_port')
                .map((row) => row.source_port_id)
        )
        if (!placed.size) {
            return { missing: [], isApart: false, hasPadNumbers: false }
        }
        const numbers = new Set(
            model
                .filter(
                    (row) =>
                        row.type === 'source_port' &&
                        placed.has(row.source_port_id)
                )
                .map((row) => SelectedPartRows.pinNumber(row))
                .filter(Boolean)
        )
        const pins = SelectedPartCircuitJson.#drawnPins(model)
        const missing = pins
            .filter(
                (row) =>
                    !placed.has(row.source_port_id) &&
                    !numbers.has(SelectedPartRows.pinNumber(row))
            )
            .map((row) => SelectedPartRows.pinNumber(row) || row.name || '?')
        return {
            missing,
            isApart: missing.length > 0 && missing.length === pins.length,
            hasPadNumbers: numbers.size > 0
        }
    }

    /**
     * Collects the pins that the sheets draw.
     * @param {object[]} model Rows of the part.
     * @returns {object[]} Source ports.
     */
    static #drawnPins(model) {
        const drawn = new Set(
            model
                .filter((row) => row.type === 'schematic_port')
                .map((row) => row.source_port_id)
        )
        return model.filter(
            (row) => row.type === 'source_port' && drawn.has(row.source_port_id)
        )
    }

    /**
     * Names the symbol of the part after its library entry, as far as the
     * sheet states one, or else after the value of the part. Symbols with the
     * same reference share one source, so each component names its own entry.
     * @param {{ drawings: { source: object, component: object }[] }} part Rows found in the open documents.
     * @param {string} partName Export artifact name.
     * @param {object} [component] Schematic component of the symbol, or else the first one.
     * @returns {string}
     */
    static symbolName(part, partName, component = part.drawings[0]?.component) {
        const source = part.drawings[0]?.source || {}
        return (
            SelectedPartCircuitJson.localName(
                component?.metadata?.kicad_symbol?.libraryReference
            ) ||
            SelectedPartCircuitJson.localName(source.library_reference) ||
            SelectedPartCircuitJson.localName(
                source.manufacturer_part_number
            ) ||
            SelectedPartCircuitJson.localName(source.display_value) ||
            partName
        )
    }

    /**
     * Describes the document after the sheet, or else the board, it is from.
     * @param {{ board: object | null, drawings: object[] }} part Rows found in the open documents.
     * @param {string} partName Export artifact name.
     * @returns {object}
     */
    static #project(part, partName) {
        const home = part.drawings[0] || part.board
        const metadata = home?.elements.find(
            (element) => element?.type === 'source_project_metadata'
        )
        return {
            type: 'source_project_metadata',
            name: partName,
            software_used_string: metadata?.software_used_string || ''
        }
    }

    /**
     * Joins what board and sheet know about the part. The sheet states the
     * value and the number of the manufacturer, the board the footprint.
     * @param {{ reference: string, source: object | null, board: object | null, drawings: object[] }} part Rows found in the open documents.
     * @param {string} sourceId Id of the joined source component.
     * @returns {object}
     */
    static #source(part, sourceId) {
        const placed = part.board?.source || {}
        const drawn = part.drawings[0]?.source || {}
        const stated = Object.fromEntries(
            Object.entries(drawn).filter(
                ([, value]) => value !== undefined && value !== ''
            )
        )
        const footprint = placed.footprint || drawn.footprint
        return {
            ftype: 'simple_chip',
            supplier_part_numbers: {},
            ...placed,
            ...stated,
            ...(footprint ? { footprint } : {}),
            type: 'source_component',
            source_component_id: sourceId,
            name:
                part.reference ||
                part.source?.name ||
                drawn.name ||
                'selected-part'
        }
    }

    /**
     * Collects the drawn rows sheet by sheet. Units of further sheets move
     * beside the first ones, so that they do not cover each other. The board
     * decides on the reference that all of them show.
     * @param {{ reference: string, board: object | null, drawings: object[] }} part Rows found in the open documents.
     * @param {object[]} board Rows of the footprint.
     * @returns {{ rows: object[] }[]}
     */
    static #sheets(part, board) {
        const used = SelectedPartCircuitJson.#ownIds(board)
        const isShared = (elements) => elements === part.board?.elements
        const sheets = []
        for (const drawing of part.drawings) {
            const sheet = sheets.find(
                ({ elements }) => elements === drawing.elements
            )
            if (sheet) sheet.components.push(drawing.component)
            else {
                sheets.push({
                    elements: drawing.elements,
                    components: [drawing.component]
                })
            }
        }

        let right = null
        return sheets.map(({ elements, components }, index) => {
            let rows = SelectedPartCircuitJson.#sheetRows(
                elements,
                components,
                isShared(elements)
            )
            if (part.board) {
                rows = SelectedPartReferenceRows.renamed(
                    rows,
                    part.drawings,
                    part.reference
                )
            }
            if (!isShared(elements)) {
                rows = SelectedPartCircuitJson.#withFreeIds(rows, used)
            }
            SelectedPartCircuitJson.#ownIds(rows).forEach((id) => used.add(id))

            const box = SelectedPartCircuitJson.#box(rows)
            if (right !== null && box) {
                const gap =
                    UNIT_GAP / SelectedPartRowConventions.of(elements).sheetUnit
                rows = SelectedPartCircuitJson.#moved(
                    rows,
                    right + gap - box.minX
                )
                right += gap + box.maxX - box.minX
            } else if (box) {
                right = box.maxX
            }
            return { rows, index }
        })
    }

    /**
     * Collects the rows of the units on one sheet and their pins.
     * @param {object[]} elements Rows of the sheet.
     * @param {object[]} components Schematic components of the part.
     * @param {boolean} isShared Whether the board stands in the same document.
     * @returns {object[]}
     */
    static #sheetRows(elements, components, isShared) {
        const drawn = elements.filter((element) =>
            components.some(
                (component) =>
                    element === component ||
                    (element?.type !== 'schematic_component' &&
                        SelectedPartRows.isOwned(element, component))
            )
        )
        const portIds = new Set(drawn.map((row) => row.source_port_id))
        // The board brings the pins of the part, if it is the same document.
        const ports = isShared
            ? []
            : elements.filter(
                  (element) =>
                      element?.type === 'source_port' &&
                      portIds.has(element.source_port_id)
              )
        return [...ports, ...drawn]
    }

    /**
     * Joins the pins of the symbol with the pads of the footprint by number.
     * The sheet names the pin, the board adds its hints.
     * @param {object[]} drawn Rows of the sheets.
     * @param {object[]} board Rows of the board.
     * @returns {object[]}
     */
    static #joinPorts(drawn, board) {
        const pins = new Map()
        for (const row of drawn) {
            const number = SelectedPartRows.pinNumber(row)
            if (row.type === 'source_port' && number && !pins.has(number)) {
                pins.set(number, { ...row })
            }
        }

        const joinedIds = new Map()
        const placed = []
        for (const row of board) {
            const pin =
                row.type === 'source_port'
                    ? pins.get(SelectedPartRows.pinNumber(row))
                    : null
            if (!pin) {
                placed.push(row)
                continue
            }
            joinedIds.set(row.source_port_id, pin.source_port_id)
            const hints = [
                ...new Set([
                    ...(pin.port_hints || []),
                    ...(row.port_hints || [])
                ])
            ]
            if (hints.length) pin.port_hints = hints
        }

        const joined = new Map(
            [...pins.values()].map((pin) => [pin.source_port_id, pin])
        )
        return [
            ...drawn.map((row) =>
                row.type === 'source_port'
                    ? joined.get(row.source_port_id) || row
                    : row
            ),
            ...placed.map((row) =>
                joinedIds.has(row.source_port_id)
                    ? {
                          ...row,
                          source_port_id: joinedIds.get(row.source_port_id)
                      }
                    : row
            )
        ]
    }

    /**
     * Strips the library from the name of a library entry.
     * @param {unknown} value Name such as `Library:Entry`.
     * @returns {string}
     */
    static localName(value) {
        const name = String(value ?? '').trim()
        return name.split(':').filter(Boolean).at(-1) || ''
    }

    /**
     * Gives rows free ids where another document already uses them.
     * @param {object[]} rows Rows of one document.
     * @param {Set<string>} used Ids of the other documents.
     * @returns {object[]}
     */
    static #withFreeIds(rows, used) {
        const renamed = new Map()
        for (const id of SelectedPartCircuitJson.#ownIds(rows)) {
            if (!used.has(id)) continue
            let number = 2
            while (used.has(id + '_' + number)) number += 1
            renamed.set(id, id + '_' + number)
        }
        if (!renamed.size) return rows
        return rows.map((row) =>
            Object.fromEntries(
                Object.entries(row).map(([field, value]) => [
                    field,
                    field.endsWith('_id') ? renamed.get(value) || value : value
                ])
            )
        )
    }

    /**
     * Drops references to rows that stayed behind, such as nets and groups.
     * The id of an asset names a file of the document, which is no row.
     * @param {object[]} rows Rows of the part.
     * @returns {object[]}
     */
    static #withoutForeignIds(rows) {
        const known = SelectedPartCircuitJson.#ownIds(rows)
        return rows.map((row) =>
            Object.fromEntries(
                Object.entries(row).filter(([field, value]) => {
                    if (field === 'asset_id') return true
                    if (field.endsWith('_id')) return known.has(value)
                    return (
                        !field.endsWith('_ids') ||
                        (Array.isArray(value) &&
                            value.flat().every((id) => known.has(id)))
                    )
                })
            )
        )
    }

    /**
     * Collects the ids that rows give themselves.
     * @param {object[]} rows CircuitJSON rows.
     * @returns {Set<string>}
     */
    static #ownIds(rows) {
        return new Set(rows.map((row) => row[row.type + '_id']).filter(Boolean))
    }

    /**
     * Returns the horizontal extent of drawn rows.
     * @param {object[]} rows Rows of one sheet.
     * @returns {{ minX: number, maxX: number } | null}
     */
    static #box(rows) {
        const values = []
        for (const row of rows) {
            if (!/^schematic_/u.test(row.type)) continue
            const reach = Math.max(
                Number(row.radius) || 0,
                Number(row.width) / 2 || 0
            )
            SelectedPartCircuitJson.#eachX(row, (x) => {
                values.push(x - reach, x + reach)
                return x
            })
        }
        if (!values.length) return null
        return {
            minX: values.reduce((left, right) => Math.min(left, right)),
            maxX: values.reduce((left, right) => Math.max(left, right))
        }
    }

    /**
     * Moves drawn rows to the side.
     * @param {object[]} rows Rows of one sheet.
     * @param {number} distance Distance in units of the sheet.
     * @returns {object[]}
     */
    static #moved(rows, distance) {
        return rows.map((row) =>
            /^schematic_/u.test(row.type)
                ? SelectedPartCircuitJson.#eachX(row, (x) => x + distance)
                : row
        )
    }

    /**
     * Copies a row and passes each of its horizontal places through a change.
     * @param {any} value Row or a part of it.
     * @param {(x: number) => number} change Returns the new place.
     * @returns {any}
     */
    static #eachX(value, change) {
        if (Array.isArray(value)) {
            return value.map((entry) =>
                SelectedPartCircuitJson.#eachX(entry, change)
            )
        }
        if (!value || typeof value !== 'object') return value
        return Object.fromEntries(
            Object.entries(value).map(([field, entry]) => {
                if (field === 'metadata') return [field, entry]
                if (/^x\d?$/u.test(field) && typeof entry === 'number') {
                    return [field, change(entry)]
                }
                return [field, SelectedPartCircuitJson.#eachX(entry, change)]
            })
        )
    }
}
