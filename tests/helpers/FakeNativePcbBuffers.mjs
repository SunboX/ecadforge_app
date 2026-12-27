import { OleCompoundDocumentWriter } from 'altium-toolkit/extensions'

// Size of the fixed part of a generated text record. Records of this size
// carry the native comment and designator flags.
const TEXT_PAYLOAD_SIZE = 136

// Wide-string index of a text whose string is stored in the record itself.
const NO_WIDE_STRING = 0xffffffff

// Layer numbers of pads.
const PAD_LAYERS = { top: 1, bottom: 32 }

// Width and height of a pad in mil.
const PAD_SIZE = 40

// Net or polygon index of a pad that belongs to none.
const NO_INDEX = 0xffff

// Number of the shape of a hole that is longer than wide.
const SLOT_HOLE = 2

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
 * @param {{ designator: string, footprint: string, uniqueId?: string, side?: 'top' | 'bottom', rotation?: number }} part Placed part.
 * @returns {Uint8Array}
 */
function createComponentRecord(part) {
    const payload = new TextEncoder().encode(
        '|SELECTION=FALSE|LAYER=' +
            (part.side || 'top').toUpperCase() +
            '|X=100mil|Y=100mil|ROTATION=' +
            (part.rotation || 0) +
            '|PATTERN=' +
            part.footprint +
            '|SOURCELIBREFERENCE=GENERIC_PART' +
            '|SOURCEDESCRIPTION=Generic part|SOURCEDESIGNATOR=' +
            part.designator +
            (part.uniqueId ? '|SOURCEUNIQUEID=\\' + part.uniqueId : '') +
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
 * Encodes the shape of the hole of a pad as the last block of its record.
 * @param {{ length: number, rotation: number }} slot Length in mil, and angle in the pad.
 * @returns {Uint8Array}
 */
function createSlotBlock({ length, rotation }) {
    const block = new Uint8Array(596)
    const view = new DataView(block.buffer)

    view.setUint8(262, SLOT_HOLE)
    view.setInt32(263, length * 10000, true)
    view.setFloat64(267, rotation, true)

    return block
}

/**
 * Encodes one pad as the six blocks of a native record.
 * @param {number} componentIndex Index of the owning component.
 * @param {{ name: string, x: number, y: number, layer?: number, sizes?: (number | [number, number])[], hole?: number, slot?: { length: number, rotation: number }, isRound?: boolean, rotation?: number }} pad Name and place in mil, its layer if it is not on the side of the part, its sizes on the top, inner, and bottom layers, as one number for square pads or as width and height, the width of its hole, its length and angle in the pad if it is a slot, whether the pad has round ends, and its angle.
 * @param {'top' | 'bottom'} side Side of the board.
 * @returns {Uint8Array}
 */
function createPadRecord(
    componentIndex,
    {
        name,
        x,
        y,
        layer,
        sizes = [PAD_SIZE, PAD_SIZE, PAD_SIZE],
        hole = 0,
        slot,
        isRound = false,
        rotation = 0
    },
    side
) {
    const label = new TextEncoder().encode(name)
    // Records with a block for the hole have a longer main block, too.
    const main = new Uint8Array(slot ? 120 : 61)
    const view = new DataView(main.buffer)

    main[0] = layer ?? PAD_LAYERS[side]
    view.setUint16(3, NO_INDEX, true)
    view.setUint16(5, NO_INDEX, true)
    view.setUint16(7, componentIndex, true)
    view.setInt32(13, x * 10000, true)
    view.setInt32(17, y * 10000, true)
    // Width and height on the top, inner, and bottom layers.
    sizes.forEach((size, index) => {
        const [width, height] = Array.isArray(size) ? size : [size, size]
        view.setInt32(21 + index * 8, width * 10000, true)
        view.setInt32(25 + index * 8, height * 10000, true)
    })
    view.setInt32(45, hole * 10000, true)
    main.fill(isRound ? 1 : 2, 49, 52)
    view.setFloat64(52, rotation, true)
    main[60] = 1

    return concatBytes([
        new Uint8Array([2]),
        ...[
            concatBytes([new Uint8Array([label.length]), label]),
            new Uint8Array(1),
            new Uint8Array(1),
            new Uint8Array(1),
            main,
            slot ? createSlotBlock(slot) : new Uint8Array(0)
        ].flatMap((block) => {
            const length = new Uint8Array(4)
            new DataView(length.buffer).setUint32(0, block.length, true)
            return [length, block]
        })
    ])
}

/**
 * Encodes one copper area on the top layer as a native record.
 * @param {{ x: number, y: number }[]} corners Corners in mil.
 * @returns {Uint8Array}
 */
function createRegionRecord(corners) {
    const facts = new TextEncoder().encode('V7_LAYER=TOP|KIND=0\0')
    const head = new Uint8Array(5 + 22)
    const headView = new DataView(head.buffer)
    const contour = new Uint8Array(4 + corners.length * 16)
    const contourView = new DataView(contour.buffer)

    headView.setUint8(0, 11)
    headView.setUint32(1, head.length - 5 + facts.length + contour.length, true)
    headView.setUint8(5, PAD_LAYERS.top)
    // Net, polygon, and part.
    for (const offset of [3, 5, 7]) {
        headView.setUint16(5 + offset, NO_INDEX, true)
    }
    headView.setUint32(5 + 18, facts.length, true)
    contourView.setUint32(0, corners.length, true)
    corners.forEach(({ x, y }, index) => {
        contourView.setFloat64(4 + index * 16, x * 10000, true)
        contourView.setFloat64(12 + index * 16, y * 10000, true)
    })

    return concatBytes([head, facts, contour])
}

/**
 * Encodes the outline and the layers of a board as a native record.
 * @param {{ x: number, y: number, arc?: { x: number, y: number, radius: number, startAngle: number, endAngle: number } }[]} corners Corners in mil, and the arc to the next one if it is no line.
 * @param {Record<number, string>} layerNames Names of layers by their numbers.
 * @returns {Uint8Array}
 */
function createOutlineRecord(corners, layerNames) {
    const names = Object.entries(layerNames).map(
        ([layer, name]) => `|LAYER${layer}NAME=${name}`
    )
    const fields = [...corners, corners[0]].map(
        ({ x, y, arc }, index) =>
            `|KIND${index}=${arc ? 1 : 0}|VX${index}=${x}mil|VY${index}=${y}mil` +
            `|CX${index}=${arc?.x || 0}mil|CY${index}=${arc?.y || 0}mil` +
            `|SA${index}=${arc?.startAngle || 0}|EA${index}=${arc?.endAngle || 0}` +
            `|R${index}=${arc?.radius || 0}mil`
    )
    const payload = new TextEncoder().encode(
        [...names, ...fields].join('') + '\0'
    )
    const length = new Uint8Array(4)

    new DataView(length.buffer).setUint32(0, payload.length, true)

    return concatBytes([length, payload])
}

/**
 * Creates a generated native board file with placed parts. Every part owns
 * its designator, a free footprint text, its comment if it has one, and its
 * pads. The unique id is that of the symbol that it was made from.
 * @param {{ designator: string, footprint: string, comment?: string, uniqueId?: string, side?: 'top' | 'bottom', rotation?: number, pads?: { name: string, x: number, y: number, layer?: number, sizes?: (number | [number, number])[], hole?: number, slot?: { length: number, rotation: number }, isRound?: boolean, rotation?: number }[] }[]} parts Placed parts.
 * @param {{ outline?: { x: number, y: number, arc?: { x: number, y: number, radius: number, startAngle: number, endAngle: number } }[], layerNames?: Record<number, string>, regions?: { x: number, y: number }[][], records?: Record<string, Uint8Array[]> }} [options] Corners of the board, names of the layers of a board with corners, corners of copper areas on its top layer, and further records by the name of their storage.
 * @returns {ArrayBuffer}
 */
export function createNativePcbBuffer(
    parts,
    { outline, layerNames = {}, regions = [], records = {} } = {}
) {
    const texts = parts.flatMap((part, index) => [
        createTextRecord(index, part.designator, 'designator'),
        ...(part.comment === undefined
            ? []
            : [createTextRecord(index, part.comment, 'comment')]),
        createTextRecord(index, 'KEEP CLEAR', 'free')
    ])
    const pads = parts.flatMap((part, index) =>
        (part.pads || []).map((pad) =>
            createPadRecord(index, pad, part.side || 'top')
        )
    )
    const header = (count) => {
        const bytes = new Uint8Array(4)
        new DataView(bytes.buffer).setUint32(0, count, true)
        return bytes
    }

    const bytes = OleCompoundDocumentWriter.write({
        streams: new Map([
            ...(outline
                ? [['Board6/Data', createOutlineRecord(outline, layerNames)]]
                : []),
            ['Components6/Data', concatBytes(parts.map(createComponentRecord))],
            ['Texts6/Header', header(texts.length)],
            ['Texts6/Data', concatBytes(texts)],
            ...(pads.length
                ? [
                      ['Pads6/Header', header(pads.length)],
                      ['Pads6/Data', concatBytes(pads)]
                  ]
                : []),
            ...(regions.length
                ? [
                      ['Regions6/Header', header(regions.length)],
                      [
                          'Regions6/Data',
                          concatBytes(regions.map(createRegionRecord))
                      ]
                  ]
                : []),
            ...Object.entries(records).flatMap(([storage, list]) => [
                [storage + '/Header', header(list.length)],
                [storage + '/Data', concatBytes(list)]
            ])
        ])
    })

    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
}
