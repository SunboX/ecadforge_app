import { CircuitJsonUnits } from 'circuitjson-toolkit'

const TEXT_TYPES = new Set([
    'schematic_text',
    'schematic_net_label',
    'schematic_table_cell'
])
// How sheets are usually drawn, in text heights: neighboring pins stand two of
// them apart, and a symbol takes up about six.
const PIN_STEP = 2
const SYMBOL_SIZE = 6
// Text height from which margins no longer grow, just below the 1.27 of sheets
// in millimeters. Larger margins would only cover more of the sheet.
const FULL_TEXT_SIZE = 1.25
const FULL_MARGINS = Object.freeze({ size: 4, padding: 1.6, radius: 1.2 })

/**
 * Derives the margins of selection frames and click areas from one sheet.
 *
 * CircuitJSON fixes no physical scale for schematics: a resistor takes up one
 * unit in one document and eight in another one. A fixed margin that suits the
 * latter covers whole neighbors in the former.
 */
export class SchematicSelectionScale {
    /**
     * Resolves the margins for all symbols of one sheet.
     * @param {object[]} elements Canonical rows.
     * @param {{ bounds: { minX: number, minY: number, maxX: number, maxY: number }, pins: object[] }[]} areas Areas of the placed symbols with their ports.
     * @returns {{ size: number, padding: number, radius: number }} Smallest size of a frame before its padding, padding per side and corner radius.
     */
    static resolve(elements, areas) {
        const textSize = Math.max(
            SchematicSelectionScale.#typicalTextSize(elements),
            SchematicSelectionScale.#typicalPinStep(areas) / PIN_STEP,
            SchematicSelectionScale.#typicalSymbolSize(areas) / SYMBOL_SIZE
        )
        if (!textSize || textSize >= FULL_TEXT_SIZE) return FULL_MARGINS

        const share = textSize / FULL_TEXT_SIZE
        return {
            size: FULL_MARGINS.size * share,
            padding: FULL_MARGINS.padding * share,
            radius: FULL_MARGINS.radius * share
        }
    }

    /**
     * Resolves the median height of all visible texts.
     * @param {object[]} elements Canonical rows.
     * @returns {number} Text height, or 0 for a sheet without texts.
     */
    static #typicalTextSize(elements) {
        return SchematicSelectionScale.#median(
            elements
                .filter((element) => TEXT_TYPES.has(element?.type))
                .filter((element) => element.text)
                .map((element) =>
                    CircuitJsonUnits.optionalLength(element.font_size)
                )
        )
    }

    /**
     * Resolves the median distance between neighboring pins on one side of a
     * symbol.
     * @param {{ pins: object[] }[]} areas Areas with their ports.
     * @returns {number} Distance, or 0 without neighboring pins.
     */
    static #typicalPinStep(areas) {
        return SchematicSelectionScale.#median(
            areas.flatMap(({ pins }) => SchematicSelectionScale.#pinSteps(pins))
        )
    }

    /**
     * Lists the distances between neighboring pins of one symbol.
     * @param {object[]} pins Port rows.
     * @returns {number[]} Distances.
     */
    static #pinSteps(pins) {
        const sides = new Map()
        for (const pin of pins) {
            const center = CircuitJsonUnits.optionalPoint(pin.center)
            const side = pin.facing_direction || pin.side_of_component
            if (!center || !side) continue

            const upright = side === 'left' || side === 'right'
            const places = sides.get(side) || []
            places.push(upright ? center.y : center.x)
            sides.set(side, places)
        }

        return [...sides.values()].flatMap((places) =>
            places
                .sort((left, right) => left - right)
                .slice(1)
                .map((place, index) => place - places[index])
        )
    }

    /**
     * Resolves the median length of the longer side of all symbols.
     * @param {{ bounds: { minX: number, minY: number, maxX: number, maxY: number } }[]} areas Areas.
     * @returns {number} Length, or 0 without a symbol of any extent.
     */
    static #typicalSymbolSize(areas) {
        return SchematicSelectionScale.#median(
            areas.map(({ bounds }) =>
                Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY)
            )
        )
    }

    /**
     * Resolves the lower median of all positive numbers.
     * @param {(number | null)[]} values Numbers.
     * @returns {number} Median, or 0 without a positive number.
     */
    static #median(values) {
        const sizes = values
            .filter((value) => value > 1e-6)
            .sort((left, right) => left - right)

        return sizes[Math.floor((sizes.length - 1) / 2)] || 0
    }
}
