import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from './FakeNativeSchematicBuffers.mjs'
import { createNativePcbBuffer } from './FakeNativePcbBuffers.mjs'

/** Records that a part with two pins takes up on a sheet. */
const RECORDS_PER_PART = 5

/** Writes made-up Altium sheets and boards with a few small parts. */
export class FakeAltiumParts {
    /**
     * Writes a sheet. Every part has two pins.
     * @param {{ reference?: string, symbol: string, value: string, id: string }[]} parts References, names of the symbols, values, and unique ids.
     * @returns {Uint8Array}
     */
    static sheet(parts) {
        const records = parts.flatMap(
            ({ reference = 'U1', symbol, value, id }, index) => {
                // The sheet is object zero.
                const owner = `|OwnerIndex=${1 + RECORDS_PER_PART * index}`
                const y = 100 + 60 * index
                const pin = (number, x, side) =>
                    `|RECORD=2${owner}|OwnerPartId=1|PinConglomerate=${side}` +
                    `|PinLength=20|Location.X=${x}|Location.Y=${y}` +
                    `|Name=N${number}|Designator=${number}`
                const text = (record, name, content) =>
                    `|RECORD=${record}${owner}|IndexInSheet=-1|OwnerPartId=-1` +
                    `|Location.X=180|Location.Y=${y + 25}|FontID=1|Text=${content}|Name=${name}`
                return [
                    `|RECORD=1|LibReference=${symbol}|DesignItemId=${symbol}` +
                        '|PartCount=2|DisplayModeCount=1|OwnerPartId=-1' +
                        `|CurrentPartId=1|Location.X=200|Location.Y=${y}|UniqueID=${id}`,
                    pin(1, 180, 58),
                    pin(2, 230, 56),
                    text(34, 'Designator', reference),
                    text(41, 'Comment', value)
                ]
            }
        )
        return new Uint8Array(
            createNativeSchematicBuffer([
                ...createNativeSheetRecords(400, 300),
                ...records
            ])
        )
    }

    /**
     * Writes a board.
     * @param {{ reference?: string, value?: string, id?: string, pads: string[] }[]} parts References, values, unique ids of the symbols, and names of the pads.
     * @returns {Uint8Array}
     */
    static board(parts) {
        return new Uint8Array(
            createNativePcbBuffer(
                parts.map(({ reference = 'U1', value, id, pads }, row) => ({
                    designator: reference,
                    footprint: 'BLOCK',
                    comment: value,
                    uniqueId: id,
                    pads: pads.map((name, column) => ({
                        name,
                        x: 100 + 100 * column,
                        y: 100 + 100 * row
                    }))
                })),
                {
                    outline: [
                        { x: 0, y: 0 },
                        { x: 1000, y: 0 },
                        { x: 1000, y: 800 },
                        { x: 0, y: 800 }
                    ]
                }
            )
        )
    }
}
