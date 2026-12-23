import { KicadStrokeFont } from 'kicad-toolkit/extensions'

/** First character of the tables, the exclamation mark. */
const FIRST = 33

/**
 * Room before each printable ASCII letter of the font Arial by its style, in
 * thousandths of the text size, as KiCad draws it. Letters may reach out of it.
 */
const ARIAL_BEFORE = Object.freeze({
    regular: Object.freeze([
        120, 64, 14, 50, 81, 60, 61, 85, 85, 44, 78, 116, 44, 127, 0, 58, 152,
        42, 59, 18, 58, 53, 66, 57, 58, 126, 116, 77, 78, 77, 61, 76, -2, 102,
        70, 108, 111, 115, 74, 112, 130, 40, 102, 102, 104, 107, 68, 108, 60,
        110, 63, 33, 110, 6, 17, 6, 4, 28, 95, 0, 27, 37, -21, 61, 51, 92, 55,
        48, 51, 13, 45, 92, 93, -64, 93, 90, 92, 92, 46, 92, 49, 91, 43, 25, 90,
        18, 4, 10, 23, 27, 39, 128, 32, 59
    ]),
    bold: Object.freeze([
        126, 77, 13, 48, 60, 62, 63, 73, 46, 20, 59, 80, 45, 101, -1, 59, 111,
        35, 53, 27, 62, 59, 59, 57, 45, 137, 116, 64, 59, 64, 73, 42, 0, 102,
        66, 101, 102, 104, 67, 102, 95, 24, 105, 108, 99, 104, 60, 102, 60, 102,
        50, 29, 101, 0, 4, 0, -1, 15, 99, -1, 27, 78, -13, 29, 50, 92, 59, 57,
        45, 17, 57, 99, 101, -64, 94, 101, 87, 99, 56, 95, 62, 92, 32, 21, 97,
        7, 6, 8, 10, 24, 41, 120, 31, 46
    ]),
    italic: Object.freeze([
        78, 189, 64, 71, 136, 111, 178, 118, -74, 161, 126, 34, 64, 81, -71, 99,
        207, 83, 77, 63, 97, 116, 169, 105, 94, 80, 34, 126, 126, 126, 178, 76,
        -28, 60, 127, 62, 63, 63, 136, 59, 80, 46, 62, 56, 62, 69, 127, 60, 129,
        66, 98, 175, 136, 174, 175, -45, 164, 34, 8, 119, -83, 98, -88, 204, 62,
        46, 78, 74, 73, 63, 36, 46, 42, -169, 48, 36, 46, 46, 69, -14, 71, 46,
        53, 78, 87, 111, 109, -1, 0, 28, 73, 129, -118, 112
    ]),
    boldItalic: Object.freeze([
        87, 211, 67, 62, 127, 116, 211, 92, -109, 137, 113, 14, 55, 62, -60, 90,
        167, 85, 71, 38, 88, 113, 146, 92, 88, 98, 57, 119, 113, 119, 172, 91,
        -15, 56, 133, 60, 57, 55, 123, 60, 49, 41, 56, 63, 57, 63, 122, 57, 122,
        62, 87, 168, 127, 158, 164, -42, 161, 35, 14, 109, -78, 147, -13, 188,
        63, 50, 84, 83, 81, 76, 43, 59, 56, -153, 53, 55, 50, 59, 85, -7, 84,
        45, 31, 105, 98, 105, 101, -31, 8, 24, 59, 120, -119, 94
    ])
})

/** Room behind the same letters. */
const ARIAL_BEHIND = Object.freeze({
    regular: Object.freeze([
        116, 65, 17, 65, 87, 32, 65, 51, 51, 49, 78, 124, 44, 122, 0, 67, 256,
        73, 63, 67, 56, 64, 63, 61, 61, 122, 124, 77, 78, 77, 70, 51, -2, 74,
        55, 74, 75, 64, 88, 113, 126, 109, 3, 49, 106, 115, 63, 61, 51, 18, 73,
        28, 113, 11, 16, 9, 11, 35, 23, 0, 91, 37, -16, 148, 59, 57, 13, 101,
        58, -48, 93, 95, 95, 96, 5, 98, 90, 96, 52, 56, 100, -19, 54, 10, 100,
        16, 11, 10, 12, 30, 33, 128, 39, 58
    ]),
    bold: Object.freeze([
        133, 70, 17, 62, 66, 22, 60, 45, 73, 29, 59, 101, 45, 97, -1, 69, 228,
        70, 60, 32, 42, 50, 62, 63, 64, 137, 143, 66, 59, 64, 63, 4, 6, 69, 71,
        70, 70, 64, 85, 108, 91, 113, 3, 42, 99, 112, 56, 64, 18, 7, 69, 29,
        112, 1, 1, 1, -1, 27, 27, -1, 99, 80, -7, 127, 48, 55, 35, 88, 52, -41,
        90, 94, 97, 101, 14, 97, 91, 94, 50, 52, 88, -18, 67, 17, 98, 17, 0, 13,
        22, 29, 36, 119, 46, 46
    ]),
    italic: Object.freeze([
        -36, -104, -32, -24, 52, 22, -95, -112, 81, -69, 29, 143, -1, 139, -186,
        -13, 108, -8, -1, 20, -22, -17, -55, -11, 7, 18, 22, 28, 29, 28, -6, 50,
        70, 17, -11, 14, -62, -69, 17, -45, -34, -50, -104, 45, -55, -49, 7,
        -43, 6, -11, -6, -132, -45, -126, -165, -143, -148, -36, -158, 6, -71,
        -25, 52, 32, 42, 29, -15, -59, 34, -182, -11, 38, -63, -63, -76, -59,
        29, 39, 22, 29, 6, -120, -1, -60, -1, -83, -77, -53, -85, -17, -155,
        127, 35, 6
    ]),
    boldItalic: Object.freeze([
        -28, -46, -38, -28, 35, 22, -127, -144, 59, -88, 4, 91, -8, 94, -183,
        -21, 63, -21, -6, -6, -29, -28, -64, -15, -3, 22, 18, 11, 4, 10, -10,
        -45, 69, 17, -32, -3, -76, -111, -11, -59, -76, -60, -111, 41, -63, -57,
        -8, -49, -8, -27, -13, -137, -60, -176, -174, -164, -165, -80, -148,
        -13, -59, 11, -7, 3, 32, 13, -11, -81, 1, -193, -17, 28, -73, -74, -81,
        -71, 29, 28, 17, 7, -20, -119, 6, -81, -11, -87, -87, -78, -90, -27,
        -141, 119, 36, -1
    ])
})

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
     * @param {{ isBold?: boolean, isItalic?: boolean }} [style] Style of the font.
     * @returns {{ before: number, behind: number }} Parts of the text size.
     */
    static ofArial(text, { isBold = false, isItalic = false } = {}) {
        const letters = [...text.trim()]
        if (!letters.length) return { before: 0, behind: 0 }
        const slanted = isBold ? 'boldItalic' : 'italic'
        const style = isItalic ? slanted : isBold ? 'bold' : 'regular'
        const room = (tables, letter) =>
            (tables[style][letter.codePointAt(0) - FIRST] ?? OTHER) / 1000
        return {
            before: room(ARIAL_BEFORE, letters[0]),
            behind: room(ARIAL_BEHIND, letters.at(-1))
        }
    }
}
