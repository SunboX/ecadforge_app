import { PcbPadLayers } from './PcbPadLayers.mjs'

/** Outer copper layers, by their side. Signal layers in between follow the top. */
const OUTER_LAYERS = Object.freeze({ top: 1, bottom: 32 })

/** First and last plane. Altium Designer stores planes inverted. */
const PLANES = Object.freeze({ first: 39, last: 54 })

/** Number of inner signal layers that Altium Designer has. */
const INNER_LAYER_COUNT = 30

/**
 * Numbers the copper layers of a board as Altium Designer does.
 *
 * Rows count inner layers from the top. Altium Designer numbers signal layers
 * and planes on their own and in the order of their creation, so boards that
 * come from there state the number of every layer. On all other boards the inner
 * layers become signal layers in their order.
 */
export class SelectedPartAltiumCopperLayers {
    /** @type {number[]} */
    #inner

    /**
     * Reads the inner layers of a board.
     * @param {{ num_layers?: number, altium_copper_layer_ids?: number[] }} [board] Board row.
     */
    constructor(board) {
        const count = Math.max((Number(board?.num_layers) || 2) - 2, 0)
        const stated = Array.isArray(board?.altium_copper_layer_ids)
            ? board.altium_copper_layer_ids.slice(1, -1).map(Number)
            : []
        this.#inner = stated.length
            ? stated
            : Array.from(
                  { length: Math.min(count, INNER_LAYER_COUNT) },
                  (_, index) => OUTER_LAYERS.top + 1 + index
              )
    }

    /**
     * Tells whether a layer is an outer one, which has masks.
     * @param {number} layerId Number in Altium Designer.
     * @returns {boolean}
     */
    static isOuter(layerId) {
        return Object.values(OUTER_LAYERS).includes(layerId)
    }

    /**
     * Tells whether a layer is a plane, on which every object is a gap in the
     * copper.
     * @param {number} layerId Number in Altium Designer.
     * @returns {boolean}
     */
    static isPlane(layerId) {
        return layerId >= PLANES.first && layerId <= PLANES.last
    }

    /**
     * Counts the inner copper layers.
     * @returns {number}
     */
    get innerCount() {
        return this.#inner.length
    }

    /**
     * Lists the layers on which drawings are copper.
     * @returns {number[]} Numbers in Altium Designer from the top to the bottom.
     */
    get signals() {
        return [
            OUTER_LAYERS.top,
            ...this.#inner.filter(
                (layerId) => !SelectedPartAltiumCopperLayers.isPlane(layerId)
            ),
            OUTER_LAYERS.bottom
        ]
    }

    /**
     * Returns the number of an inner layer.
     * @param {number} place Place below the top, which is 1 for the first one.
     * @returns {number | undefined} Number in Altium Designer, or nothing if it has no such layer.
     */
    inner(place) {
        if (!(place >= 1)) return undefined
        // Rows can name a layer that their board does not count.
        return (
            this.#inner[place - 1] ??
            (place <= INNER_LAYER_COUNT ? OUTER_LAYERS.top + place : undefined)
        )
    }

    /**
     * Returns the copper layer that a row or a point of a trace names.
     * @param {object} row Row or point.
     * @returns {number} Number in Altium Designer.
     */
    of(row) {
        return (
            this.inner(PcbPadLayers.innerNumber(row)) ??
            OUTER_LAYERS[row.layer?.name || row.layer] ??
            OUTER_LAYERS.top
        )
    }
}
