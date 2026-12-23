/** Name of an inner copper layer in CircuitJSON and in KiCad files. */
const INNER_NAME = /^(?:inner|In)(\d+)(?:\.Cu)?$/u

/**
 * Knows which inner copper layers rows are really on. CircuitJSON has names for
 * eight inner layers. Rows of boards with more share the last one for all that
 * lie deeper, and state the layer of their KiCad file beside.
 */
export class PcbExactLayers {
    /**
     * Counts all inner layers in the names that a row and its route points use.
     * @param {object} row CircuitJSON row.
     * @returns {object} The same row, or a copy with other layer names.
     */
    static of(row) {
        if (!String(row?.type).startsWith('pcb_')) return row
        const named = PcbExactLayers.#named(row)
        if (!Array.isArray(row.route)) return named
        const route = row.route.map((point) => PcbExactLayers.#named(point))
        return route.every((point, index) => point === row.route[index])
            ? named
            : { ...named, route }
    }

    /**
     * Names the layers of a row or of one point of a route.
     * @param {object} entry Row or point.
     * @returns {object}
     */
    static #named(entry) {
        const stated = [entry?.source_layer, entry?.source_layers]
            .flat()
            .map((name) => PcbExactLayers.#number(name))
            .filter((number) => number > 0)
        if (!stated.length) return entry
        const changes = {}
        const number = PcbExactLayers.#number(entry.layer)
        // A layer has its own name or, if it lies deeper, the last one.
        const exact = Math.min(...stated.filter((place) => place >= number))
        if (number && exact > number && Number.isFinite(exact)) {
            changes.layer = 'inner' + exact
        }
        const layers = Array.isArray(entry.layers) ? entry.layers : []
        const isInner = (layer) => PcbExactLayers.#number(layer) > 0
        if (layers.some(isInner)) {
            changes.layers = [
                ...layers.filter((layer) => !isInner(layer)),
                ...stated.map((place) => 'inner' + place)
            ]
        }
        return Object.keys(changes).length ? { ...entry, ...changes } : entry
    }

    /**
     * Reads the number of an inner layer.
     * @param {any} layer Name, or an object with the name.
     * @returns {number} Number from the top, or zero for every other layer.
     */
    static #number(layer) {
        const name = String(layer?.name ?? layer ?? '')
        return Number(INNER_NAME.exec(name)?.[1] ?? 0)
    }
}
