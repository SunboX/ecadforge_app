/** Facts about a board that its footprints need, with the names of its row. */
const FACTS = Object.freeze([
    'num_layers',
    'thickness',
    'altium_copper_layer_ids'
])

/**
 * Knows the board that a footprint was placed on. Its rows name inner layers by
 * their place in the stack, and 3D models count their height from the middle of
 * the board, so neither can be read without it. The document of a single part
 * has no board, which would need an outline. Its footprint states these facts
 * itself instead, as `source_board`.
 */
export class SelectedPartBoard {
    /**
     * Returns what is known about the board of a footprint.
     * @param {object[]} elements Rows of the document the footprint is in.
     * @param {object} [component] Row of the footprint.
     * @returns {{ num_layers?: number, thickness?: number, altium_copper_layer_ids?: number[] }} Facts, empty if the document tells none.
     */
    static of(elements, component) {
        const board =
            elements.find((element) => element?.type === 'pcb_board') ||
            component?.source_board
        return Object.fromEntries(
            FACTS.filter((name) => board?.[name] !== undefined).map((name) => [
                name,
                board[name]
            ])
        )
    }

    /**
     * Makes the footprint among the rows of a part state its board.
     * @param {object[]} rows Rows of the part.
     * @param {object[]} elements Rows of the document they are from.
     * @returns {object[]}
     */
    static stated(rows, elements) {
        return rows.map((row) => {
            if (row.type !== 'pcb_component') return row
            const facts = SelectedPartBoard.of(elements, row)
            return Object.keys(facts).length
                ? { ...row, source_board: facts }
                : row
        })
    }
}
