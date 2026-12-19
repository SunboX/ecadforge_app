import { OleCompoundDocumentWriter } from 'altium-toolkit/extensions'

// Size of the fixed part of a generated text record. Records of this size
// carry the native comment and designator flags.
const TEXT_PAYLOAD_SIZE = 136

// Wide-string index of a text whose string is stored in the record itself.
const NO_WIDE_STRING = 0xffffffff

/**
 * Joins byte chunks.
 * @param {Uint8Array[]} chunks Byte chunks.
 * @returns {Uint8Array}
 */
function concatBytes(chunks) {
    const bytes = new Uint8Array(
        chunks.reduce((total, chunk) => total + chunk.length, 0)
    )
    let offset = 0

    for (const chunk of chunks) {
        bytes.set(chunk, offset)
        offset += chunk.length
    }

    return bytes
}

/**
 * Encodes one placed component as a length-prefixed native record.
 * @param {{ designator: string, footprint: string }} part Placed part.
 * @returns {Uint8Array}
 */
function createComponentRecord(part) {
    const payload = new TextEncoder().encode(
        '|SELECTION=FALSE|LAYER=TOP|X=100mil|Y=100mil|ROTATION=0|PATTERN=' +
            part.footprint +
            '|SOURCELIBREFERENCE=GENERIC_PART' +
            '|SOURCEDESCRIPTION=Generic part|SOURCEDESIGNATOR=' +
            part.designator +
            '|NAMEON=TRUE|COMMENTON=FALSE\0'
    )
    const length = new Uint8Array(4)

    new DataView(length.buffer).setUint32(0, payload.length, true)

    return concatBytes([length, payload])
}

/**
 * Encodes one text that a component owns.
 * @param {number} componentIndex Index of the owning component.
 * @param {string} text Text content.
 * @param {'comment' | 'designator' | 'free'} role Native text role.
 * @returns {Uint8Array}
 */
function createTextRecord(componentIndex, text, role) {
    const label = new TextEncoder().encode(text)
    const head = new Uint8Array(5 + TEXT_PAYLOAD_SIZE)
    const headView = new DataView(head.buffer)
    const tail = new Uint8Array(5)

    headView.setUint8(0, 5)
    headView.setUint32(1, TEXT_PAYLOAD_SIZE, true)
    headView.setUint8(5, 33)
    headView.setUint16(5 + 7, componentIndex, true)
    headView.setUint16(5 + 25, 1, true)
    headView.setUint8(5 + 40, role === 'comment' ? 1 : 0)
    headView.setUint8(5 + 41, role === 'designator' ? 1 : 0)
    headView.setUint32(5 + 115, NO_WIDE_STRING, true)
    new DataView(tail.buffer).setUint32(0, label.length + 1, true)
    tail[4] = label.length

    return concatBytes([head, tail, label])
}

/**
 * Creates a generated native board file with placed parts. Every part owns
 * its designator, a free footprint text, and its comment if it has one.
 * @param {{ designator: string, footprint: string, comment?: string }[]} parts Placed parts.
 * @returns {ArrayBuffer}
 */
export function createNativePcbBuffer(parts) {
    const texts = parts.flatMap((part, index) => [
        createTextRecord(index, part.designator, 'designator'),
        ...(part.comment === undefined
            ? []
            : [createTextRecord(index, part.comment, 'comment')]),
        createTextRecord(index, 'KEEP CLEAR', 'free')
    ])
    const textHeader = new Uint8Array(4)

    new DataView(textHeader.buffer).setUint32(0, texts.length, true)

    const bytes = OleCompoundDocumentWriter.write({
        streams: new Map([
            ['Components6/Data', concatBytes(parts.map(createComponentRecord))],
            ['Texts6/Header', textHeader],
            ['Texts6/Data', concatBytes(texts)]
        ])
    })

    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
}
