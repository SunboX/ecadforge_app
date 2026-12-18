import { OleCompoundDocumentWriter } from 'altium-toolkit/extensions'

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
 * appended afterwards takes the next native object number.
 * @param {number} width Sheet width.
 * @param {number} height Sheet height.
 * @returns {string[]}
 */
export function createNativeSheetRecords(width, height) {
    return [
        '|HEADER=Protel for Windows - Schematic Capture Binary File Version 5.0',
        '|RECORD=31|CustomX=' +
            width +
            '|CustomY=' +
            height +
            '|VisibleGridSize=10' +
            '|SnapGridSize=5|BorderOn=F|TitleBlockOn=F|CustomMarginWidth=10' +
            '|CustomXZones=6|CustomYZones=4|FontIdCount=1|Size1=10' +
            '|FontName1=Times New Roman|Bold1=F|Rotation1=0'
    ]
}

/**
 * Creates a generated native schematic file from its text records.
 * @param {string[]} records Text records in serialization order, starting
 * with the stream header and the sheet.
 * @returns {ArrayBuffer}
 */
export function createNativeSchematicBuffer(records) {
    const bytes = OleCompoundDocumentWriter.write({
        streams: new Map([['FileHeader', createFramedStream(records)]])
    })

    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
}
