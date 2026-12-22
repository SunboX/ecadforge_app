/**
 * Tells which point of a text its place states.
 */
export class SelectedPartAltiumTextAnchor {
    /**
     * Reads the name of an alignment, such as `top_left` or `center`.
     * @param {unknown} alignment Name in a row. Rows without one mean the center.
     * @returns {{ x: number, y: number }} Point of the text, from 0 at its lower left corner up to 1.
     */
    static of(alignment) {
        const name = String(alignment ?? '')
        const part = (low, high) =>
            name.includes(low) ? 0 : name.includes(high) ? 1 : 0.5
        return { x: part('left', 'right'), y: part('bottom', 'top') }
    }
}
