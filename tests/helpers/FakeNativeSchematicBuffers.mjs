import { OleCompoundDocumentWriter } from 'altium-toolkit/extensions'

// Header record that opens every native schematic record stream. It is not
// an object, so the record that follows it is object zero of its stream.
const STREAM_HEADER =
    '|HEADER=Protel for Windows - Schematic Capture Binary File Version 5.0'

/**
 * Encodes text records as one native length-prefixed schematic stream.
 * @param {string[]} records Text records in serialization order.
 * @returns {Uint8Array}
 */
function createFramedStream(records) {
    const frames = records.map((record) => {
        const payload = new TextEncoder().encode(record + '\0')
        const frame = new Uint8Array(4 + payload.length)

        new DataView(frame.buffer).setUint16(0, payload.length, true)
        frame.set(payload, 4)

        return frame
    })
    const bytes = new Uint8Array(
        frames.reduce((total, frame) => total + frame.length, 0)
    )
    let offset = 0

    for (const frame of frames) {
        bytes.set(frame, offset)
        offset += frame.length
    }

    return bytes
}

/**
 * Lists the two records that open a generated native schematic stream: the
 * stream header and the sheet. The sheet is object zero, so every record
 * appended afterwards takes the next native object number. It is marked as a
 * custom sheet, because a stored size counts for such a sheet only.
 * @param {number} width Sheet width.
 * @param {number} height Sheet height.
 * @returns {string[]}
 */
export function createNativeSheetRecords(width, height) {
    return [
        STREAM_HEADER,
        '|RECORD=31|CustomX=' +
            width +
            '|CustomY=' +
            height +
            '|UseCustomSheet=T|VisibleGridSize=10' +
            '|SnapGridSize=5|BorderOn=F|TitleBlockOn=F|CustomMarginWidth=10' +
            '|CustomXZones=6|CustomYZones=4|FontIdCount=1|Size1=10' +
            '|FontName1=Times New Roman|Bold1=F|Rotation1=0'
    ]
}

/**
 * Spells every field name of the given text records in upper case and keeps
 * the field values. Native field names are not case sensitive, and some
 * native streams store all of them in upper case.
 * @param {string[]} records Text records.
 * @returns {string[]}
 */
export function spellFieldNamesInUpperCase(records) {
    return records.map((record) =>
        record
            .split('|')
            .map((field) => {
                const separator = field.indexOf('=')

                return separator < 0
                    ? field
                    : field.slice(0, separator).toUpperCase() +
                          field.slice(separator)
            })
            .join('|')
    )
}

/**
 * Creates a generated native schematic file from its text records.
 * @param {string[]} records Text records of the primary stream in
 * serialization order, starting with the stream header and the sheet.
 * @param {string[]} [auxiliaryRecords] Text records of the auxiliary stream
 * after its stream header. The first of them is object zero of that stream.
 * @returns {ArrayBuffer}
 */
export function createNativeSchematicBuffer(records, auxiliaryRecords) {
    const streams = new Map([['FileHeader', createFramedStream(records)]])

    if (auxiliaryRecords) {
        streams.set(
            'Additional',
            createFramedStream([STREAM_HEADER, ...auxiliaryRecords])
        )
    }

    const bytes = OleCompoundDocumentWriter.write({ streams })

    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
}
