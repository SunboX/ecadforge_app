import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from './FakeNativeSchematicBuffers.mjs'

/**
 * A symbol for another sheet, 80 units wide and high.
 * @typedef {object} FakeAltiumSymbol
 * @property {number} x Left edge.
 * @property {number} y Upper edge, where y grows upwards.
 * @property {string} name Name of the sheet.
 * @property {string} file File of the sheet.
 * @property {[string, 'left' | 'right', number][]} entries Names of the entries, their side, and their distance from the upper edge.
 */

/** Writes made-up Altium sheets that refer to each other. */
export class FakeAltiumSheets {
    /** Width and height of the sheet symbols. */
    static SIZE = 80

    /**
     * Writes a sheet.
     * @param {object} content What the sheet shows.
     * @param {FakeAltiumSymbol[]} [content.symbols] Symbols for other sheets.
     * @param {[string, number, number][]} [content.ports] Names of the ports and their left ends.
     * @param {[number, number, number, number][]} [content.wires] Both ends of the wires.
     * @returns {Uint8Array}
     */
    static sheet({ symbols = [], ports = [], wires = [] }) {
        const records = []
        for (const { x, y, name, file, entries } of symbols) {
            // The sheet is object zero.
            const owner = `|OwnerIndex=${records.length + 1}`
            const text = `${owner}|IndexInSheet=-1|OwnerPartId=-1|Location.X=${x}|FontID=1`
            records.push(
                `|RECORD=15|OwnerPartId=-1|Location.X=${x}|Location.Y=${y}` +
                    `|XSize=${FakeAltiumSheets.SIZE}|YSize=${FakeAltiumSheets.SIZE}|IsSolid=T|SymbolType=Normal`,
                ...entries.map(
                    ([entry, side, distance]) =>
                        `|RECORD=16${owner}|OwnerPartId=-1${side === 'right' ? '|Side=1' : ''}` +
                        `|DistanceFromTop=${distance / 10}|IOType=3|Name=${entry}`
                ),
                `|RECORD=32${text}|Location.Y=${y + 5}|Text=${name}`,
                `|RECORD=33${text}|Location.Y=${y - 85}|Text=${file}`
            )
        }
        records.push(
            ...ports.map(
                ([name, x, y]) =>
                    `|RECORD=18|OwnerPartId=-1|Style=3|IOType=3|Alignment=1|Width=60|Height=10` +
                    `|Location.X=${x}|Location.Y=${y}|Name=${name}`
            ),
            ...wires.map(
                ([x1, y1, x2, y2]) =>
                    `|RECORD=27|LocationCount=2|X1=${x1}|Y1=${y1}|X2=${x2}|Y2=${y2}`
            )
        )
        return new Uint8Array(
            createNativeSchematicBuffer([
                ...createNativeSheetRecords(600, 400),
                ...records
            ])
        )
    }
}
