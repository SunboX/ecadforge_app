/** Fields in which rows of one pad differ from layer to layer. */
const LAYER_FIELDS = new Set(['pcb_smtpad_id', 'layer', 'source_layer'])

/** Layers of a pad on all layers, and of its openings, as KiCad names them. */
const ALL_KICAD_LAYERS = Object.freeze(['*.Cu', '*.Mask'])

/** Name of an inner copper layer, which CircuitJSON counts from the top. */
const INNER_LAYER = /^inner(\d+)$/u

/**
 * Knows on which copper layers the pads without a hole are. A row of
 * CircuitJSON names one layer only, so a pad on several layers has a row on
 * each of them. All of these rows have the same port, which names the layers.
 */
export class PcbPadLayers {
    /**
     * Sorts the rows of pads without a hole by the pad they describe.
     * @param {object[]} elements CircuitJSON rows.
     * @returns {object[][]} Rows of every pad, in the order of the first ones.
     */
    static byPad(elements) {
        const rows = elements.filter((row) => row?.type === 'pcb_smtpad')
        const layers = PcbPadLayers.#portLayers(elements)
        const pads = new Map()
        for (const row of rows) {
            // Ports of one layer never join rows, whatever their ids are.
            const isShared = layers
                .get(row.pcb_port_id)
                ?.has(PcbPadLayers.#name(row.layer))
            const key = isShared ? row.pcb_port_id : row
            pads.set(key, [...(pads.get(key) || []), row])
        }
        return [...pads.values()]
    }

    /**
     * Describes every pad by one row, as libraries do. A pad that has another
     * shape on some of its layers keeps a row for each of them.
     * @param {object[]} elements CircuitJSON rows.
     * @returns {object[]} Rows, in which pads on several layers have the list `layers`. Pads on inner layers name their layers in KiCad too.
     */
    static join(elements) {
        const joined = new Map()
        for (const rows of PcbPadLayers.byPad(elements)) {
            const isWhole = PcbPadLayers.#isWhole(rows)
            for (const [index, row] of rows.entries()) {
                if (isWhole) {
                    joined.set(
                        row,
                        index ? null : PcbPadLayers.#onAllLayers(rows)
                    )
                } else {
                    joined.set(row, PcbPadLayers.#onOneLayer(row))
                }
            }
        }
        return elements
            .map((row) => (joined.has(row) ? joined.get(row) : row))
            .filter((row) => row !== null)
    }

    /**
     * Returns the number of the inner layer a pad is on.
     * @param {object} row Pad row.
     * @returns {number} Number from the top, or zero for an outer layer.
     */
    static innerNumber(row) {
        const match = INNER_LAYER.exec(PcbPadLayers.#name(row.layer))
        return match ? Number(match[1]) : 0
    }

    /**
     * Tells whether a joined row describes a pad on all copper layers.
     * @param {object} row Pad row.
     * @returns {boolean}
     */
    static isOnAllLayers(row) {
        const names = PcbPadLayers.#names(row.layers)
        return names.has('top') && names.has('bottom')
    }

    /**
     * Collects the layers of the ports that are on several.
     * @param {object[]} elements CircuitJSON rows.
     * @returns {Map<string, Set<string>>} Layer names by the id of the port.
     */
    static #portLayers(elements) {
        return new Map(
            elements
                .filter((row) => row?.type === 'pcb_port' && row.pcb_port_id)
                .map((row) => [
                    row.pcb_port_id,
                    PcbPadLayers.#names(row.layers)
                ])
                .filter(([, names]) => names.size > 1)
        )
    }

    /**
     * Tells whether rows are the same copper on both sides and in between.
     * @param {object[]} rows Rows of one pad.
     * @returns {boolean}
     */
    static #isWhole(rows) {
        const names = PcbPadLayers.#names(rows.map((row) => row.layer))
        const shapes = new Set(rows.map((row) => PcbPadLayers.#shape(row)))
        return (
            names.size === rows.length &&
            names.has('top') &&
            names.has('bottom') &&
            shapes.size === 1
        )
    }

    /**
     * Joins the rows of a pad that is the same on all layers.
     * @param {object[]} rows Rows of one pad, at least one.
     * @returns {object}
     */
    static #onAllLayers(rows) {
        return {
            ...rows[0],
            layers: rows.map((row) => row.layer),
            source_layers: rows[0].source_layers || [...ALL_KICAD_LAYERS]
        }
    }

    /**
     * Names the KiCad layer of a pad on an inner layer. It has no openings in
     * the masks, which pads on the outer layers have without saying so.
     * @param {object} row Pad row.
     * @returns {object}
     */
    static #onOneLayer(row) {
        const inner = PcbPadLayers.innerNumber(row)
        return inner && !row.source_layers
            ? { ...row, source_layers: ['In' + inner + '.Cu'] }
            : row
    }

    /**
     * Writes down all that a row states besides its layer.
     * @param {object} row Pad row.
     * @returns {string}
     */
    static #shape(row) {
        return JSON.stringify(
            Object.entries(row)
                .filter(([field]) => !LAYER_FIELDS.has(field))
                .sort(([left], [right]) => (left < right ? -1 : 1))
        )
    }

    /**
     * Collects layer names.
     * @param {unknown} layers Layers as rows state them.
     * @returns {Set<string>}
     */
    static #names(layers) {
        return new Set(
            (Array.isArray(layers) ? layers : []).map((layer) =>
                PcbPadLayers.#name(layer)
            )
        )
    }

    /**
     * Returns the name of a layer.
     * @param {any} layer Name, or an object with the name.
     * @returns {string}
     */
    static #name(layer) {
        return String(layer?.name ?? layer ?? '')
    }
}
