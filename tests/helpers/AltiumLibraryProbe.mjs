import { OleCompoundDocument } from 'altium-toolkit/extensions'

/** Number of the record that shows a 3D model in a footprint. */
const BODY = 12

/** Number of the record of an area. */
const REGION = 11

/** Settings of masks beside the records of a footprint. */
const MASKS = 'ExtendedPrimitiveInformation/Data'

/** Steps of a footprint in a mil. */
const STEPS_PER_MIL = 10000

/**
 * Reads exported Altium libraries the way that Altium Designer stores them.
 */
export class AltiumLibraryProbe {
    /**
     * Reads the records of the only symbol of a library.
     * @param {Uint8Array} bytes `.SchLib` file.
     * @returns {{ pins: { number: string, name: string, x: number, y: number, length: number }[], records: Record<string, string>[] }} Places in steps of 10 mil.
     */
    static symbol(bytes) {
        const data = AltiumLibraryProbe.#data(bytes)
        const pins = []
        const records = []
        for (let offset = 0; offset < data.length; ) {
            const size = AltiumLibraryProbe.#view(data).getUint32(offset, true)
            const start = offset + 4
            offset = start + (size & 0xffffff)
            const block = data.subarray(start, offset)
            if (size >>> 24) pins.push(AltiumLibraryProbe.#pin(block))
            else records.push(AltiumLibraryProbe.#fields(block))
        }
        return { pins, records }
    }

    /**
     * Reads pads, lines, areas, texts, and 3D bodies of the only footprint of a library.
     * @param {Uint8Array} bytes `.PcbLib` file.
     * @returns {{ pads: { number: string, layer: number, x: number, y: number, width: number, height: number, isRound: boolean, hole: number, holeLength: number, holeRotation: number, copperOffset: { x: number, y: number }, hasPaste: boolean, hasMaskOpening: boolean, rotation: number, corner: number }[], tracks: { layer: number, width: number }[], regions: { layer: number, points: { x: number, y: number }[], hasPaste: boolean, hasMaskOpening: boolean }[], texts: { text: string, layer: number, x: number, y: number, rotation: number, isMirrored: boolean, height: number, font: { name: string, isBold: boolean, isItalic: boolean } | null, isInverted: boolean, margin: number, frame: { width: number, height: number, point: number } | null }[], bodies: Record<string, string>[] }} Places in mil, corners in percent.
     */
    static footprint(bytes) {
        const data = AltiumLibraryProbe.#data(bytes)
        const view = AltiumLibraryProbe.#view(data)
        const result = {
            pads: [],
            tracks: [],
            regions: [],
            texts: [],
            bodies: []
        }
        const masks = AltiumLibraryProbe.#masks(bytes)
        let offset = 0
        let index = 0
        const part = () => {
            const start = offset + 4
            offset = start + view.getUint32(offset, true)
            return data.subarray(start, offset)
        }
        part()
        while (offset < data.length) {
            const kind = data[offset]
            offset += 1
            // Pads have six parts, texts have two, and all others have one.
            const parts = Array.from(
                { length: { 2: 6, 5: 2 }[kind] ?? 1 },
                part
            )
            if (kind === 2) result.pads.push(AltiumLibraryProbe.#pad(parts))
            if (kind === 4) {
                const line = AltiumLibraryProbe.#view(parts[0])
                result.tracks.push({
                    layer: line.getUint8(0),
                    width: line.getInt32(29, true) / STEPS_PER_MIL
                })
            }
            if (kind === REGION) {
                result.regions.push(
                    AltiumLibraryProbe.#region(parts[0], masks.get(index))
                )
            }
            index += 1
            if (kind === 5) {
                const place = AltiumLibraryProbe.#view(parts[0])
                result.texts.push({
                    text: AltiumLibraryProbe.#text(parts[1].subarray(1)),
                    layer: place.getUint8(0),
                    x: place.getInt32(13, true) / STEPS_PER_MIL,
                    y: place.getInt32(17, true) / STEPS_PER_MIL,
                    rotation: place.getFloat64(27, true),
                    isMirrored: place.getUint8(35) === 1,
                    height: place.getInt32(21, true) / STEPS_PER_MIL,
                    // Without a TrueType font Altium Designer draws strokes.
                    font:
                        place.getUint8(43) === 1
                            ? {
                                  name: AltiumLibraryProbe.#wideText(
                                      parts[0].subarray(46, 110)
                                  ),
                                  isBold: place.getUint8(44) === 1,
                                  isItalic: place.getUint8(45) === 1
                              }
                            : null,
                    // Altium Designer inverts the letters of TrueType fonts only.
                    isInverted:
                        place.getUint8(43) === 1 && place.getUint8(110) === 1,
                    margin: place.getInt32(111, true) / STEPS_PER_MIL,
                    frame:
                        place.getUint8(123) === 1
                            ? {
                                  width:
                                      place.getInt32(124, true) / STEPS_PER_MIL,
                                  height:
                                      place.getInt32(128, true) / STEPS_PER_MIL,
                                  point: place.getUint8(132)
                              }
                            : null
                })
            }
            if (kind === BODY) {
                const size = AltiumLibraryProbe.#view(parts[0]).getUint32(
                    18,
                    true
                )
                result.bodies.push(
                    AltiumLibraryProbe.#fields(parts[0].subarray(22, 22 + size))
                )
            }
        }
        return result
    }

    /**
     * Reads an area without its holes.
     * @param {Uint8Array} bytes Content of its record.
     * @param {Record<string, string>} [masks] Settings of the masks over it.
     * @returns {{ layer: number, points: { x: number, y: number }[], hasPaste: boolean, hasMaskOpening: boolean }}
     */
    static #region(bytes, masks) {
        const view = AltiumLibraryProbe.#view(bytes)
        const start = 22 + view.getUint32(18, true)
        const place = (at) => view.getFloat64(at, true) / STEPS_PER_MIL
        return {
            layer: bytes[0],
            points: Array.from(
                { length: view.getUint32(start, true) },
                (_, index) => ({
                    x: place(start + 4 + 16 * index),
                    y: place(start + 12 + 16 * index)
                })
            ),
            hasPaste: masks?.PASTEMASKEXPANSIONMODE === 'Rule',
            hasMaskOpening: masks?.SOLDERMASKEXPANSIONMODE === 'Rule'
        }
    }

    /**
     * Reads the settings of masks over other copper than pads.
     * @param {Uint8Array} bytes Library file.
     * @returns {Map<number, Record<string, string>>} Settings by the place of the record.
     */
    static #masks(bytes) {
        const document = AltiumLibraryProbe.#document(bytes)
        const name = document
            .listStreams()
            .find((stream) => stream.endsWith(MASKS))
        const result = new Map()
        if (!name) return result
        const data = document.getStream(name)
        const view = AltiumLibraryProbe.#view(data)
        for (let offset = 0; offset < data.length; ) {
            const end = offset + 4 + view.getUint32(offset, true)
            const fields = AltiumLibraryProbe.#fields(
                data.subarray(offset + 4, end)
            )
            result.set(Number(fields.PRIMITIVEINDEX), fields)
            offset = end
        }
        return result
    }

    /**
     * Opens a library.
     * @param {Uint8Array} bytes Library file.
     * @returns {OleCompoundDocument}
     */
    static #document(bytes) {
        return OleCompoundDocument.fromArrayBuffer(
            Uint8Array.from(bytes).buffer
        )
    }

    /**
     * Returns the stream with the records of the only part of a library.
     * @param {Uint8Array} bytes Library file.
     * @returns {Uint8Array}
     */
    static #data(bytes) {
        const document = AltiumLibraryProbe.#document(bytes)
        const names = document
            .listStreams()
            .filter((name) => /^(?!Library\/)[^/]+\/Data$/u.test(name))
        if (names.length !== 1) {
            throw new Error('Expected one part, found ' + names.join(', '))
        }
        return document.getStream(names[0])
    }

    /**
     * Reads a pin.
     * @param {Uint8Array} bytes Content of its record.
     * @returns {{ number: string, name: string, x: number, y: number, length: number }}
     */
    static #pin(bytes) {
        const view = AltiumLibraryProbe.#view(bytes)
        const start = 13 + bytes[12]
        const name = start + 13
        const number = name + 1 + bytes[name]
        const text = (at) =>
            AltiumLibraryProbe.#text(bytes.subarray(at + 1, at + 1 + bytes[at]))
        return {
            number: text(number),
            name: text(name),
            x: view.getInt16(start + 5, true),
            y: view.getInt16(start + 7, true),
            length: view.getInt16(start + 3, true)
        }
    }

    /**
     * Reads what a pad states about its layer, place, size, shape, hole, masks, and corners.
     * @param {Uint8Array[]} parts Parts of its record.
     * @returns {{ number: string, layer: number, x: number, y: number, width: number, height: number, isRound: boolean, hole: number, holeLength: number, holeRotation: number, copperOffset: { x: number, y: number }, hasPaste: boolean, hasMaskOpening: boolean, rotation: number, corner: number }}
     */
    static #pad(parts) {
        const extras = AltiumLibraryProbe.#view(parts[5])
        const hasExtras = parts[5].length > 0
        return {
            number: AltiumLibraryProbe.#text(parts[0].subarray(1)),
            layer: parts[4][0],
            x:
                AltiumLibraryProbe.#view(parts[4]).getInt32(13, true) /
                STEPS_PER_MIL,
            y:
                AltiumLibraryProbe.#view(parts[4]).getInt32(17, true) /
                STEPS_PER_MIL,
            width:
                AltiumLibraryProbe.#view(parts[4]).getInt32(21, true) /
                STEPS_PER_MIL,
            height:
                AltiumLibraryProbe.#view(parts[4]).getInt32(25, true) /
                STEPS_PER_MIL,
            isRound: parts[4][49] === 1,
            hole:
                AltiumLibraryProbe.#view(parts[4]).getInt32(45, true) /
                STEPS_PER_MIL,
            // One follows the rules of the board.
            hasPaste: parts[4][101] === 1,
            hasMaskOpening: parts[4][102] === 1,
            // How far the copper lies beside the hole, in the turned pad.
            copperOffset: {
                x: hasExtras ? extras.getInt32(275, true) / STEPS_PER_MIL : 0,
                y: hasExtras ? extras.getInt32(403, true) / STEPS_PER_MIL : 0
            },
            rotation: AltiumLibraryProbe.#view(parts[4]).getFloat64(52, true),
            holeLength: hasExtras
                ? extras.getInt32(263, true) / STEPS_PER_MIL
                : 0,
            holeRotation: hasExtras ? extras.getFloat64(267, true) : 0,
            corner: hasExtras ? parts[5][564] : 0
        }
    }

    /**
     * Reads a record of the form `|KEY=value`.
     * @param {Uint8Array} bytes Content of the record.
     * @returns {Record<string, string>}
     */
    static #fields(bytes) {
        return Object.fromEntries(
            AltiumLibraryProbe.#text(bytes)
                .replace(/\0$/u, '')
                .split('|')
                .filter((field) => field.includes('='))
                .map((field) => {
                    const split = field.indexOf('=')
                    return [field.slice(0, split), field.slice(split + 1)]
                })
        )
    }

    /**
     * Reads bytes as text.
     * @param {Uint8Array} bytes Source bytes.
     * @returns {string}
     */
    static #text(bytes) {
        return new TextDecoder('windows-1252').decode(bytes)
    }

    /**
     * Reads a field with letters of two bytes up to its first zero.
     * @param {Uint8Array} bytes Source bytes.
     * @returns {string}
     */
    static #wideText(bytes) {
        return new TextDecoder('utf-16le').decode(bytes).split('\0')[0]
    }

    /**
     * Returns a view of bytes.
     * @param {Uint8Array} bytes Source bytes.
     * @returns {DataView}
     */
    static #view(bytes) {
        return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    }
}
