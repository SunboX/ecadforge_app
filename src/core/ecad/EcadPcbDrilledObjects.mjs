/** Places that differ by less than one of these parts of a millimetre are one. */
const PLACES_PER_MM = 1e4

/**
 * Tells what the drilled primitives of a board are. The interaction model calls
 * all of them `via`, because clicks treat every hole alike. A list of the board
 * has to tell vias, plated pads, and holes without copper apart.
 */
export class EcadPcbDrilledObjects {
    /**
     * Sorts the drilled primitives of a board by what they are.
     * @param {object[]} primitives Interaction primitives of any kind.
     * @returns {{ pads: object[], vias: object[], holes: object[] }} Plated pads, every via once, and unplated holes.
     */
    static sort(primitives) {
        const drilled = primitives.filter(
            (primitive) => primitive.kind === 'via'
        )
        const pads = []
        const holes = []
        const vias = []
        for (const primitive of drilled) {
            const type = primitive.source?.type
            if (type === 'pcb_plated_hole') pads.push(primitive)
            else if (type === 'pcb_hole') holes.push(primitive)
            else vias.push(primitive)
        }
        return { pads, vias: EcadPcbDrilledObjects.#once(vias), holes }
    }

    /**
     * Keeps one primitive per via. A board states a via in a row of its own, in
     * the route of every trace that changes the layer there, or in both. The
     * own row can leave out the net, which the trace still knows.
     * @param {object[]} vias Vias of rows and routes.
     * @returns {object[]} All rows, and the vias that only routes state.
     */
    static #once(vias) {
        const rows = vias.filter((via) => !via.sourceRoute)
        const routed = new Map()
        for (const via of vias.filter((candidate) => candidate.sourceRoute)) {
            const place = EcadPcbDrilledObjects.#place(via)
            if (!routed.has(place)) routed.set(place, via)
        }

        const stated = new Set()
        const result = rows.map((via) => {
            const place = EcadPcbDrilledObjects.#place(via)
            stated.add(place)
            const trace = routed.get(place)?.source
            if (via.sourceTraceId || !trace) return via

            return {
                ...via,
                sourceTraceId: String(
                    via.source?.source_trace_id || trace.source_trace_id || ''
                )
            }
        })
        for (const [place, via] of routed) {
            if (!stated.has(place)) result.push(via)
        }
        return result
    }

    /**
     * Names the place of a primitive on the board.
     * @param {{ x: number, y: number }} primitive Primitive with a center.
     * @returns {string}
     */
    static #place({ x, y }) {
        return [x, y]
            .map((value) => String(Math.round(value * PLACES_PER_MM)))
            .join(' ')
    }
}
