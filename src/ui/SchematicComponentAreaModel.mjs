import { SchematicElementBounds } from './SchematicElementBounds.mjs'

// Rows that place a symbol, and the name a symbol without one goes by.
const PLACED_TYPES = new Map([
    ['schematic_component', 'Component'],
    ['schematic_symbol', 'Component'],
    ['schematic_sheet_symbol', 'Sheet']
])
// Fields by which a row names the symbol that it draws.
const OWNER_FIELDS = ['schematic_component_id', 'schematic_symbol_id']

/**
 * Finds the area that every placed symbol takes up on a canonical schematic
 * sheet.
 *
 * A placed component states the origin of its symbol, which can lie beside the
 * drawing, and native files store no size for it. The area therefore follows
 * from the rows that draw the symbol: its shapes and its pins. Texts beside a
 * symbol do not belong to its area, but they stand in for a symbol that draws
 * nothing else.
 */
export class SchematicComponentAreaModel {
    #symbols = []
    #symbolsById = new Map()
    #symbolsBySource = new Map()
    #sourcesByPort = new Map()

    /**
     * Indexes the placed symbols of one sheet and what draws them.
     * @param {object[]} elements Canonical rows.
     */
    constructor(elements) {
        const names = new Map()
        for (const element of elements) {
            if (element?.type === 'source_component') {
                const id = String(element.source_component_id || '')
                names.set(id, String(element.name || id))
            } else if (element?.type === 'source_port') {
                this.#sourcesByPort.set(
                    String(element.source_port_id || ''),
                    String(element.source_component_id || '')
                )
            }
        }

        const counts = new Map()
        for (const element of elements) {
            const fallback = PLACED_TYPES.get(element?.type)
            if (!fallback) continue
            counts.set(fallback, (counts.get(fallback) || 0) + 1)
            this.#place(
                element,
                names.get(String(element.source_component_id || '')) ||
                    String(
                        element.name || fallback + ' ' + counts.get(fallback)
                    )
            )
        }
        for (const element of elements) {
            if (PLACED_TYPES.has(element?.type)) continue
            const symbol = this.#symbolOf(element)
            if (symbol) SchematicComponentAreaModel.#draw(symbol, element)
        }
    }

    /**
     * Resolves the areas of all placed symbols in the order of the document.
     * @param {object[]} elements Canonical rows.
     * @returns {{ key: string, sheetFile?: string, bounds: { minX: number, minY: number, maxX: number, maxY: number }, bodies: { minX: number, minY: number, maxX: number, maxY: number }[], pins: object[] }[]} Component key, area, drawn boxes and ports of every symbol.
     */
    static resolve(elements) {
        return new SchematicComponentAreaModel(elements).#areas()
    }

    /**
     * Lists the areas of all symbols that show something or have an origin.
     * @returns {{ key: string, sheetFile?: string, bounds: object, bodies: object[], pins: object[] }[]} Areas.
     */
    #areas() {
        return this.#symbols
            .map(
                ({
                    key,
                    sheetFile,
                    graphics,
                    texts,
                    origin,
                    bodies,
                    pins
                }) => ({
                    key,
                    ...(sheetFile ? { sheetFile } : {}),
                    bounds: graphics || texts || origin,
                    bodies,
                    pins
                })
            )
            .filter((area) => area.bounds)
    }

    /**
     * Adds one placed symbol with the box that it states. A component that
     * draws nothing at all can still be found at its origin.
     * @param {object} element Placed row.
     * @param {string} key Component key.
     * @returns {void}
     */
    #place(element, key) {
        const center = SchematicElementBounds.resolveCenter(element)
        if (!center) return

        const box = SchematicElementBounds.resolveBox(element)
        const symbol = {
            key,
            sheetFile:
                element.type === 'schematic_sheet_symbol'
                    ? element.source_file_name
                    : undefined,
            graphics: box,
            texts: null,
            origin:
                element.type === 'schematic_component'
                    ? {
                          minX: center.x,
                          minY: center.y,
                          maxX: center.x,
                          maxY: center.y
                      }
                    : null,
            bodies: box ? [box] : [],
            pins: []
        }
        this.#symbols.push(symbol)
        for (const field of OWNER_FIELDS) {
            if (!field.startsWith(element.type)) continue
            SchematicComponentAreaModel.#register(
                this.#symbolsById,
                SchematicComponentAreaModel.#ownerKey(element, field),
                symbol
            )
        }
        SchematicComponentAreaModel.#register(
            this.#symbolsBySource,
            String(element.source_component_id || ''),
            symbol
        )
    }

    /**
     * Finds the symbol that one row draws.
     * @param {object} element Canonical row.
     * @returns {object | null} Placed symbol, or null for a row that names none
     * or leaves open which of several it means.
     */
    #symbolOf(element) {
        for (const field of OWNER_FIELDS) {
            const symbol = this.#symbolsById.get(
                SchematicComponentAreaModel.#ownerKey(element, field)
            )
            if (symbol) return symbol
        }
        if (
            element?.type !== 'schematic_port' ||
            element.schematic_component_id ||
            element.schematic_sheet_symbol_id
        ) {
            return null
        }

        // A port that names no symbol belongs to the only one of its component.
        return (
            this.#symbolsBySource.get(
                this.#sourcesByPort.get(String(element.source_port_id || ''))
            ) || null
        )
    }

    /**
     * Builds the key under which a row and its symbol find each other.
     * @param {object} element Canonical row.
     * @param {string} field Field that names the symbol.
     * @returns {string} Key, empty for a row without a value in this field.
     */
    static #ownerKey(element, field) {
        const id = element?.[field]
        return id === undefined || id === null || id === ''
            ? ''
            : field + ':' + id
    }

    /**
     * Keeps a symbol under an id, as long as it is the only one that uses it.
     * @param {Map<string, object | null>} symbols Symbols by id, null for an id
     * that several of them share.
     * @param {string} id Id.
     * @param {object} symbol Placed symbol.
     * @returns {void}
     */
    static #register(symbols, id, symbol) {
        if (id) symbols.set(id, symbols.has(id) ? null : symbol)
    }

    /**
     * Extends the area of a symbol by what one row draws.
     * @param {object} symbol Placed symbol.
     * @param {object} element Canonical row.
     * @returns {void}
     */
    static #draw(symbol, element) {
        const layer = element.type === 'schematic_text' ? 'texts' : 'graphics'
        symbol[layer] = SchematicElementBounds.merge(
            symbol[layer],
            SchematicElementBounds.resolve(element)
        )

        if (element.type === 'schematic_port') symbol.pins.push(element)

        const body = SchematicElementBounds.resolveBox(element)
        if (body) symbol.bodies.push(body)
    }
}
