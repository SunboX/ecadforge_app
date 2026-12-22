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
     * Finds the place of a text on a board. Altium Designer aligns the drawn
     * letters, while other programs align whole lines with room around them.
     * @param {Record<string, any>} row Row of a text, with lengths in millimeters.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} place How the texts of the document stand at their place.
     * @returns {{ x: number, y: number, anchor: { x: number, y: number } }} Place in millimeters, and the point of the capital letters on it, from 0 at their lower left corner up to 1. It can lie above or below them.
     */
    static onBoard(row, place) {
        const anchor = SelectedPartAltiumTextAnchor.of(
            // Notes know fewer alignments than their source files.
            row.source_anchor_alignment || row.anchor_alignment
        )
        const size = Number(row.font_size) || 1
        const pen = Number(row.stroke_width) || 0
        // Letters of any other font stand on the base line.
        const drop = row.source_font_face
            ? 0
            : place.strokeDrop - (place.penLift * pen) / size

        // The room is before the first letter or behind the last one.
        const along =
            SelectedPartAltiumTextAnchor.#inset(row, place, size, pen) *
            (1 - 2 * anchor.x) *
            (row.is_mirrored === true ? -1 : 1)
        const radians = ((Number(row.ccw_rotation) || 0) * Math.PI) / 180
        return {
            x: (row.anchor_position?.x || 0) + along * Math.cos(radians),
            y: (row.anchor_position?.y || 0) + along * Math.sin(radians),
            anchor: {
                x: anchor.x,
                y: 1 - (1 - anchor.y) * place.line + drop
            }
        }
    }

    /**
     * Returns the room between the place of a text and its letters.
     * @param {Record<string, any>} row Row of a text.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} place How the texts of the document stand at their place.
     * @param {number} size Size of the text in millimeters.
     * @param {number} pen Width of its pen in millimeters.
     * @returns {number} Length in millimeters.
     */
    static #inset(row, place, size, pen) {
        const room = row.source_font_face
            ? place.fontInset * size
            : place.strokeInset * size + place.penInset * pen
        // Inverted texts get the font Arial, whose letters bring their room.
        return row.is_knockout === true ? room - place.fontInset * size : room
    }
}
