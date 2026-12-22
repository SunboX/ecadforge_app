import { KicadStrokeFont } from 'kicad-toolkit/extensions'

/** First character of the tables, the exclamation mark. */
const FIRST = 33

/**
 * Room before each printable ASCII letter of the font Arial, in thousandths of
 * the text size, as KiCad draws it.
 */
const ARIAL_BEFORE = Object.freeze([
    120, 64, 14, 50, 81, 60, 61, 85, 85, 44, 78, 116, 44, 127, 0, 58, 152, 42,
    59, 18, 58, 53, 66, 57, 58, 126, 116, 77, 78, 77, 61, 76, -2, 102, 70, 108,
    111, 115, 74, 112, 130, 40, 102, 102, 104, 107, 68, 108, 60, 110, 63, 33,
    110, 6, 17, 6, 4, 28, 95, 0, 27, 37, -21, 61, 51, 92, 55, 48, 51, 13, 45,
    92, 93, -64, 93, 90, 92, 92, 46, 92, 49, 91, 43, 25, 90, 18, 4, 10, 23, 27,
    39, 128, 32, 59
])

/** Room behind the same letters. */
const ARIAL_BEHIND = Object.freeze([
    116, 65, 17, 65, 87, 32, 65, 51, 51, 49, 78, 124, 44, 122, 0, 67, 256, 73,
    63, 67, 56, 64, 63, 61, 61, 122, 124, 77, 78, 77, 70, 51, -2, 74, 55, 74,
    75, 64, 88, 113, 126, 109, 3, 49, 106, 115, 63, 61, 51, 18, 73, 28, 113, 11,
    16, 9, 11, 35, 23, 0, 91, 37, -16, 148, 59, 57, 13, 101, 58, -48, 93, 95,
    95, 96, 5, 98, 90, 96, 52, 56, 100, -19, 54, 10, 100, 16, 11, 10, 12, 30,
    33, 128, 39, 58
])

/** Usual room beside a letter that the tables do not have. */
const OTHER = 60

/**
 * Knows how much room KiCad leaves between the ends of a line and its letters.
 */
export class KicadLetterRoom {
    /**
     * Returns the room before and behind a line of the stroke font.
     * @param {string} text Text in one line.
     * @returns {{ before: number, behind: number }} Parts of the text size, up to the middle of the pen.
     */
    static ofStrokeFont(text) {
        const { width, strokes } = KicadStrokeFont.layoutLine(text.trim(), {
            x: 0,
            y: 0,
            sizeX: 1,
            sizeY: 1
        })
        const places = strokes.flat().map(({ x }) => x)
        if (!places.length) return { before: 0, behind: 0 }
        return {
            before: Math.min(...places),
            behind: width - Math.max(...places)
        }
    }

    /**
     * Returns the room before and behind a line of the font Arial, which also
     * stands for fonts that are not known.
     * @param {string} text Text in one line.
     * @returns {{ before: number, behind: number }} Parts of the text size.
     */
    static ofArial(text) {
        const letters = [...text.trim()]
        if (!letters.length) return { before: 0, behind: 0 }
        const room = (table, letter) =>
            (table[letter.codePointAt(0) - FIRST] ?? OTHER) / 1000
        return {
            before: room(ARIAL_BEFORE, letters[0]),
            behind: room(ARIAL_BEHIND, letters.at(-1))
        }
    }
}
