import { KicadLetterRoom } from './KicadLetterRoom.mjs'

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
     * Splits a text into its lines, since a text of Altium Designer holds only
     * one. The place of a text belongs to all of its lines together.
     * @param {Record<string, any>} row Row of a text, with lengths in millimeters.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} place How the texts of the document stand at their place.
     * @returns {Record<string, any>[]} Rows of the lines that show letters, or the row itself.
     */
    static lines(row, place) {
        const lines = String(row.text ?? '').split('\n')
        if (lines.length < 2 || !place.pitch) return [row]

        const { y } = SelectedPartAltiumTextAnchor.of(
            row.source_anchor_alignment || row.anchor_alignment
        )
        const pitch =
            (row.source_font_face ? place.pitch.other : place.pitch.stroke) *
            (Number(row.font_size) || 1) *
            (Number(row.line_spacing) || 1)
        const radians = ((Number(row.ccw_rotation) || 0) * Math.PI) / 180
        return lines
            .map((text, index) => {
                const down = pitch * (index - (1 - y) * (lines.length - 1))
                return {
                    ...row,
                    text,
                    anchor_position: {
                        x:
                            (row.anchor_position?.x || 0) +
                            down * Math.sin(radians),
                        y:
                            (row.anchor_position?.y || 0) -
                            down * Math.cos(radians)
                    }
                }
            })
            .filter(({ text }) => text.trim())
    }

    /**
     * Finds the place of a text on a board. Altium Designer aligns the drawn
     * letters in every font, while other programs align whole lines with room around them.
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

        // The room before the first letter pushes a text on, that behind the
        // last one pushes it back.
        const room = SelectedPartAltiumTextAnchor.#room(row, place, pen)
        const along =
            (room.before * (1 - anchor.x) - room.behind * anchor.x) *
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
     * Returns the room between the ends of a text and its letters.
     * @param {Record<string, any>} row Row of a text.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} place How the texts of the document stand at their place.
     * @param {number} pen Width of its pen in millimeters.
     * @returns {{ before: number, behind: number }} Lengths in millimeters.
     */
    static #room(row, place, pen) {
        if (!place.hasRoom) return { before: 0, behind: 0 }

        const text = String(row.text ?? '')
        const own = row.source_font_face
            ? KicadLetterRoom.ofArial(text, {
                  isBold: row.is_bold === true,
                  isItalic: row.is_italic === true
              })
            : KicadLetterRoom.ofStrokeFont(text)
        // Letters may be wider or narrower than they are high.
        const width = Number(row.font_width) || Number(row.font_size) || 1
        const lift = row.source_font_face ? 0 : place.penInset * pen
        return {
            before: own.before * width + lift,
            behind: own.behind * width + lift
        }
    }
}
