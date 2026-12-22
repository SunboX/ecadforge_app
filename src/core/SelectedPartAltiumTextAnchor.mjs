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

    /**
     * Finds the place of a text on a board. Altium Designer puts the feet of
     * the letters on it, while other programs align whole lines.
     * @param {Record<string, any>} row Row of a text, with lengths in millimeters.
     * @param {import('./SelectedPartRowConventions.mjs').RowConventions['textRise']} rise How the texts of the document stand at their place.
     * @returns {{ x: number, y: number }} Point of the capital letters, from 0 at their lower left corner up to 1. It can lie outside of them.
     */
    static onBoard(row, { line, strokeDrop, penLift }) {
        const anchor = SelectedPartAltiumTextAnchor.of(
            // Notes know fewer alignments than their source files.
            row.source_anchor_alignment || row.anchor_alignment
        )
        const size = Number(row.font_size) || 1
        const pen = Number(row.stroke_width) || 0
        // Letters of any other font stand on the base line.
        const drop = row.source_font_face
            ? 0
            : strokeDrop - (penLift * pen) / size
        return { x: anchor.x, y: 1 - (1 - anchor.y) * line + drop }
    }
}
