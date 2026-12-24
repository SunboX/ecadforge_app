import { zlibSync } from 'fflate'

// Size of the letters and height of their lines in units of the font.
const UNITS = 1000
const ASCENT = 900
const DESCENT = 250

/**
 * Encodes fonts that come with a native board. Their letters are plain blocks,
 * so that all widths and edges are known. Only the tables that a program needs
 * to measure letters are complete, a browser does not accept these fonts.
 */
export class FakeEmbeddedFonts {
    /**
     * Encodes a font. The size of its letters is 20/23 of the height of a text.
     * @param {string} family Name of the font.
     * @param {Record<string, { advance: number, box: [number, number, number, number] }>} letters Width and left, lower, right, and upper edge of the letters in thousandths of the font size.
     * @returns {Uint8Array} Record of the font.
     */
    static record(family, letters) {
        return FakeEmbeddedFonts.#join([
            ...[family, family, ''].map(FakeEmbeddedFonts.#name),
            new Uint8Array([0x0d, 0]),
            zlibSync(FakeEmbeddedFonts.#file(letters))
        ])
    }

    /**
     * Writes the tables of a font behind their directory.
     * @param {Record<string, { advance: number, box: [number, number, number, number] }>} letters Letters.
     * @returns {Uint8Array}
     */
    static #file(letters) {
        const words = FakeEmbeddedFonts.#words
        const codes = Object.keys(letters)
            .map((letter) => letter.charCodeAt(0))
            .sort((left, right) => left - right)
        // The first glyph stands for all missing letters.
        const glyphs = [
            { advance: 600, box: [0, 0, 600, 700] },
            ...codes.map((code) => letters[String.fromCharCode(code)])
        ]
        const tables = Object.entries({
            'OS/2': words(48, { 2: 400, 37: ASCENT, 38: DESCENT }),
            cmap: FakeEmbeddedFonts.#characterMap(codes),
            // Every outline has one contour and a box.
            glyf: words(glyphs.flatMap(({ box }) => [1, ...box])),
            head: words(27, { 6: 0x5f0f, 7: 0x3cf5, 9: UNITS }),
            hhea: words(18, { 2: ASCENT, 3: -DESCENT, 17: glyphs.length }),
            hmtx: words(
                glyphs.flatMap(({ advance, box }) => [advance, box[0]])
            ),
            loca: words([...glyphs, null].map((glyph, index) => index * 5))
        })
        let place = 12 + tables.length * 16
        const directory = tables.map(([tag, table]) => {
            const start = place
            place += table.length
            return FakeEmbeddedFonts.#join([
                new TextEncoder().encode(tag),
                words([0, 0, 0, start, 0, table.length])
            ])
        })

        return FakeEmbeddedFonts.#join([
            words([1, 0, tables.length, 0, 0, 0]),
            ...directory,
            ...tables.map(([, table]) => table)
        ])
    }

    /**
     * Writes a character map, in which the glyphs follow the first one.
     * @param {number[]} codes Rising characters.
     * @returns {Uint8Array}
     */
    static #characterMap(codes) {
        const size = (codes.length + 1) * 2
        const ends = [...codes, 0xffff]

        return FakeEmbeddedFonts.#words([
            ...[0, 1, 3, 1, 0, 12],
            ...[4, 16 + size * 4, 0, size, 0, 0, 0],
            ...ends,
            0,
            ...ends,
            ...codes.map((code, index) => index + 1 - code),
            1,
            ...ends.map(() => 0)
        ])
    }

    /**
     * Writes a name with its length.
     * @param {string} name Name.
     * @returns {Uint8Array}
     */
    static #name(name) {
        const bytes = new Uint8Array(4 + name.length * 2)
        const view = new DataView(bytes.buffer)
        view.setUint32(0, name.length * 2, true)
        for (let index = 0; index < name.length; index += 1) {
            view.setUint16(4 + index * 2, name.charCodeAt(index), true)
        }

        return bytes
    }

    /**
     * Writes numbers of two bytes.
     * @param {number[] | number} values Numbers, or how many there are.
     * @param {Record<number, number>} [known] Numbers by their place, all others are 0.
     * @returns {Uint8Array}
     */
    static #words(values, known = {}) {
        const numbers = Array.isArray(values)
            ? values
            : Array.from({ length: values }, (_, index) => known[index] ?? 0)
        const bytes = new Uint8Array(numbers.length * 2)
        const view = new DataView(bytes.buffer)
        numbers.forEach((value, index) => view.setUint16(index * 2, value))

        return bytes
    }

    /**
     * Joins pieces of a file.
     * @param {Uint8Array[]} pieces Pieces.
     * @returns {Uint8Array}
     */
    static #join(pieces) {
        return new Uint8Array(pieces.flatMap((piece) => [...piece]))
    }
}
