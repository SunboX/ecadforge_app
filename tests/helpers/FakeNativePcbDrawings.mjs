// Number of steps in one mil.
const UNITS_PER_MIL = 10000

// Places of the byte that tells what a keepout keeps away, by the kind of
// record: arc, track, and fill. Areas do without it.
const KEPT_AWAY = new Map([
    [1, 56],
    [4, 45],
    [6, 46]
])

// Net, polygon, or part index of a drawing that belongs to none.
const NO_INDEX = 0xffff

// Index of a text whose characters are in its record only.
const NO_WIDE_STRING = 0xffffffff

/**
 * Encodes the lines, vias, arcs, fills, areas, and texts of parts as native records
 * of a board. All places are in mil, with `y` counting up.
 */
export class FakeNativePcbDrawings {
    /**
     * Encodes a line.
     * @param {{ layer: number, owner?: number, width?: number }} drawing Layer number, index of the part, and width.
     * @param {[number, number][]} ends Places of both ends.
     * @returns {Uint8Array}
     */
    static track({ layer, owner = 0, width = 10 }, ends) {
        const bytes = FakeNativePcbDrawings.#head(4, 33, layer, owner)
        FakeNativePcbDrawings.#lengths(bytes, 13, [...ends.flat(), width])
        return bytes
    }

    /**
     * Encodes a via through the whole board, which belongs to no part.
     * @param {{ width?: number, hole?: number }} drawing Widths of the copper and of the hole.
     * @param {[number, number]} place Place.
     * @returns {Uint8Array}
     */
    static via({ width = 60, hole = 30 }, place) {
        const bytes = FakeNativePcbDrawings.#head(3, 203, 74, NO_INDEX)
        FakeNativePcbDrawings.#lengths(bytes, 13, [...place, width, hole])
        // First and last copper layer.
        bytes.set([1, 32], 5 + 29)
        return bytes
    }

    /**
     * Encodes an arc, which runs counter-clockwise.
     * @param {{ layer: number, owner?: number, width?: number }} drawing Layer number, index of the part, and width.
     * @param {[number, number]} center Center.
     * @param {number} radius Radius.
     * @param {[number, number]} angles First and last angle in degrees.
     * @returns {Uint8Array}
     */
    static arc({ layer, owner = 0, width = 10 }, center, radius, angles) {
        const bytes = FakeNativePcbDrawings.#head(1, 45, layer, owner)
        const view = new DataView(bytes.buffer)
        FakeNativePcbDrawings.#lengths(bytes, 13, [...center, radius])
        view.setFloat64(5 + 25, angles[0], true)
        view.setFloat64(5 + 33, angles[1], true)
        FakeNativePcbDrawings.#lengths(bytes, 41, [width])
        return bytes
    }

    /**
     * Encodes a fill, which turns around its center.
     * @param {{ layer: number, owner?: number }} drawing Layer number and index of the part.
     * @param {[number, number][]} corners Two opposite corners before the turn.
     * @param {number} rotation Angle in degrees.
     * @returns {Uint8Array}
     */
    static fill({ layer, owner = 0 }, corners, rotation) {
        const bytes = FakeNativePcbDrawings.#head(6, 50, layer, owner)
        FakeNativePcbDrawings.#lengths(bytes, 13, corners.flat())
        new DataView(bytes.buffer).setFloat64(5 + 29, rotation, true)
        return bytes
    }

    /**
     * Encodes an area with straight sides.
     * @param {{ layer: number, owner?: number }} drawing Layer number and index of the part.
     * @param {[number, number][]} corners Corners.
     * @returns {Uint8Array}
     */
    static region({ layer, owner = 0 }, corners) {
        const facts = new TextEncoder().encode('KIND=0\0')
        const places = 22 + facts.length
        const bytes = FakeNativePcbDrawings.#head(
            11,
            places + 4 + corners.length * 16,
            layer,
            owner
        )
        const view = new DataView(bytes.buffer, 5)
        bytes.fill(0, 5 + 13, 5 + 22)
        view.setUint16(14, 0, true)
        view.setUint32(18, facts.length, true)
        bytes.set(facts, 5 + 22)
        view.setUint32(places, corners.length, true)
        for (const [index, [x, y]] of corners.entries()) {
            const offset = places + 4 + index * 16
            view.setFloat64(offset, x * UNITS_PER_MIL, true)
            view.setFloat64(offset + 8, y * UNITS_PER_MIL, true)
        }
        return bytes
    }

    /**
     * Marks a drawing as a keepout.
     * @param {Uint8Array} drawing Record of the drawing.
     * @param {number} [keptAway] Bits for vias, tracks, copper areas, and pads without and with a hole. All of them if omitted.
     * @returns {Uint8Array} Record of the keepout.
     */
    static keepout(drawing, keptAway = 0x1f) {
        const place = KEPT_AWAY.get(drawing[0])
        const size = Math.max(drawing.length, place ? 5 + place + 1 : 0)
        const bytes = new Uint8Array(size)
        bytes.set(drawing)
        new DataView(bytes.buffer).setUint32(1, size - 5, true)
        bytes[5 + 2] |= 2
        if (place) bytes[5 + place] = keptAway
        return bytes
    }

    /**
     * Encodes a text, which starts at its place. It has the stroke font unless
     * it names a TrueType font. A mirrored text runs the other way before it
     * turns around its place. An inverted text has a TrueType font and a filled
     * area, which either reaches around the letters or has a size and holds the
     * text at one of nine points, with an inset from the edges that the text is
     * aligned to.
     * @param {{ layer: number, owner?: number, height?: number, rotation?: number, isMirrored?: boolean, margin?: number, frame?: { width: number, height: number, point: number, inset?: number }, font?: string, isBold?: boolean }} drawing Layer number, index of the part, height, angle in degrees, whether it is mirrored, the filled area of an inverted text, the characters in the field of the font name, and whether the letters are bold.
     * @param {[number, number]} place Place.
     * @param {string} text Shown characters.
     * @returns {Uint8Array}
     */
    static text(
        {
            layer,
            owner = 0,
            height = 40,
            rotation = 0,
            isMirrored = false,
            margin,
            frame,
            font = '',
            isBold = false
        },
        place,
        text
    ) {
        const isInverted = Boolean(frame || margin >= 0)
        const label = new TextEncoder().encode(text)
        const head = FakeNativePcbDrawings.#head(
            5,
            frame ? 137 : 136,
            layer,
            owner
        )
        const view = new DataView(head.buffer, 5)
        FakeNativePcbDrawings.#lengths(head, 13, [...place, height])
        view.setUint16(25, 1, true)
        view.setFloat64(27, rotation, true)
        view.setUint8(35, isMirrored ? 1 : 0)
        FakeNativePcbDrawings.#lengths(head, 36, [6])
        view.setUint8(44, isBold ? 1 : 0)
        if (font || isInverted) {
            view.setUint8(43, 1)
            for (const [index, letter] of [...font].entries()) {
                view.setUint16(46 + index * 2, letter.charCodeAt(0), true)
            }
        }
        if (isInverted) {
            view.setUint8(110, 1)
            FakeNativePcbDrawings.#lengths(head, 111, [margin ?? 0])
        }
        if (frame) {
            view.setUint8(123, 1)
            FakeNativePcbDrawings.#lengths(head, 124, [
                frame.width,
                frame.height
            ])
            view.setUint8(132, frame.point)
            FakeNativePcbDrawings.#lengths(head, 133, [frame.inset ?? 0])
        }
        view.setUint32(115, NO_WIDE_STRING, true)
        const bytes = new Uint8Array(head.length + 5 + label.length)
        bytes.set(head)
        new DataView(bytes.buffer).setUint32(
            head.length,
            label.length + 1,
            true
        )
        bytes[head.length + 4] = label.length
        bytes.set(label, head.length + 5)
        return bytes
    }

    /**
     * Starts a record.
     * @param {number} kind Number of the kind of record.
     * @param {number} size Bytes after the head.
     * @param {number} layer Layer number.
     * @param {number} owner Index of the part.
     * @returns {Uint8Array}
     */
    static #head(kind, size, layer, owner) {
        const bytes = new Uint8Array(5 + size)
        const view = new DataView(bytes.buffer)
        bytes[0] = kind
        view.setUint32(1, size, true)
        bytes[5] = layer
        view.setUint16(5 + 3, NO_INDEX, true)
        view.setUint16(5 + 5, NO_INDEX, true)
        view.setUint16(5 + 7, owner, true)
        return bytes
    }

    /**
     * Writes lengths one after the other.
     * @param {Uint8Array} bytes Record, which gets the lengths.
     * @param {number} start Place of the first one after the head.
     * @param {number[]} lengths Lengths in mil.
     * @returns {void}
     */
    static #lengths(bytes, start, lengths) {
        const view = new DataView(bytes.buffer)
        for (const [index, length] of lengths.entries()) {
            view.setInt32(
                5 + start + index * 4,
                Math.round(length * UNITS_PER_MIL),
                true
            )
        }
    }
}
