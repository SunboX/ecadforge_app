import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadBomRowSorter } from '../../src/core/ecad/EcadBomRowSorter.mjs'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'

// Parts that share one footprint per class, so only their values tell the
// rows of a class apart. The order mixes the classes on purpose.
const PARTS = [
    { designator: 'C1', footprint: 'CHIP_SMALL', comment: '100nF' },
    { designator: 'R1', footprint: 'CHIP_SMALL', comment: '10k' },
    { designator: 'L1', footprint: 'CHIP_SMALL', comment: '4.7uH' },
    { designator: 'R2', footprint: 'CHIP_SMALL', comment: '470' },
    { designator: 'C2', footprint: 'CHIP_SMALL', comment: '22pF' },
    { designator: 'R3', footprint: 'CHIP_SMALL', comment: '10k' },
    { designator: 'U1', footprint: 'BODY_LARGE', comment: 'LOGIC-A' }
]

// Rows in the order of the value column: resistances, capacitances and
// inductances by size, then text.
const ROWS_BY_VALUE = [
    ['470', ['R2']],
    ['10k', ['R1', 'R3']],
    ['22pF', ['C2']],
    ['100nF', ['C1']],
    ['4.7uH', ['L1']],
    ['LOGIC-A', ['U1']]
]

/**
 * Creates a generated native schematic that places the given parts. No wire
 * is drawn, so the pins of the parts are on no net.
 * @param {{ designator: string, comment: string, pins?: number, symbol?: string }[]} parts Placed parts.
 * @returns {ArrayBuffer}
 */
function createSchematicBuffer(parts) {
    const records = createNativeSheetRecords(1200, 300)

    parts.forEach((part, index) => {
        // The stream header is not an object and the sheet is object zero,
        // so the next record takes the number of records before it less one.
        const owner = records.length - 1
        const x = 100 + index * 120
        const owned = '|OwnerIndex=' + owner + '|IndexInSheet=-1|OwnerPartId=-1'

        records.push(
            '|RECORD=1|LibReference=' +
                (part.symbol ?? 'GENERIC_PART') +
                '|PartCount=2' +
                '|DisplayModeCount=1|OwnerPartId=-1|CurrentPartId=1' +
                '|Location.X=' +
                x +
                '|Location.Y=120|UniqueID=UID' +
                index,
            '|RECORD=34' +
                owned +
                '|Location.X=' +
                x +
                '|Location.Y=140|FontID=1|Name=Designator|Text=' +
                part.designator,
            '|RECORD=41' +
                owned +
                '|Location.X=' +
                x +
                '|Location.Y=100|FontID=1|Name=Comment|Text=' +
                part.comment
        )

        for (let pin = 1; pin <= (part.pins || 0); pin += 1) {
            records.push(
                '|RECORD=2|OwnerIndex=' +
                    owner +
                    '|OwnerPartId=1|PinConglomerate=48|PinLength=10' +
                    '|Location.X=' +
                    x +
                    '|Location.Y=' +
                    (100 + pin * 20) +
                    '|Name=' +
                    pin +
                    '|Designator=' +
                    pin
            )
        }
    })

    return createNativeSchematicBuffer(records)
}

/**
 * Loads one generated file and returns its BOM rows.
 * @param {string} name File name.
 * @param {ArrayBuffer} buffer File bytes.
 * @returns {Promise<object[]>}
 */
async function loadBomRows(name, buffer) {
    const result = await EcadParserService.parseEntries([{ name, buffer }])

    assert.equal(result.documents.length, 1)

    return EcadDocumentBom.resolve(result.documents[0])
}

/**
 * Lists value and designators of BOM rows ordered by the value column.
 * @param {object[]} rows BOM rows.
 * @param {'asc' | 'desc'} [direction] Sort direction.
 * @returns {[string, string[]][]}
 */
function listByValue(rows, direction = 'asc') {
    return EcadBomRowSorter.sort(rows, { column: 'value', direction }).map(
        (row) => [row.value, row.designators]
    )
}

test('Altium schematic BOM rows carry values and split by value', async () => {
    const rows = await loadBomRows(
        'neutral_sheet.SchDoc',
        createSchematicBuffer(PARTS)
    )

    assert.deepEqual(listByValue(rows), ROWS_BY_VALUE)
})

test('Altium schematic parts off every net add no BOM rows of their pins', async () => {
    const rows = await loadBomRows(
        'neutral_sheet.SchDoc',
        createSchematicBuffer([
            { designator: 'R1', comment: '10k', pins: 2 },
            { designator: 'S1', comment: 'PUSH-A', pins: 4 },
            { designator: 'R2', comment: '10k', pins: 2 }
        ])
    )

    assert.deepEqual(listByValue(rows), [
        ['10k', ['R1', 'R2']],
        ['PUSH-A', ['S1']]
    ])
})

test('Altium schematic BOM rows name the symbols of their parts', async () => {
    const rows = await loadBomRows(
        'neutral_sheet.SchDoc',
        createSchematicBuffer([
            { designator: 'U1', comment: 'LOGIC-A', symbol: 'EVEN GATE' },
            { designator: 'U2', comment: 'LOGIC-A', symbol: 'ODD_GATE' },
            { designator: 'U3', comment: 'LOGIC-A', symbol: 'EVEN GATE' }
        ])
    )

    assert.deepEqual(
        rows.map((row) => [row.designators, row.pattern, row.source]),
        [
            [['U1', 'U3'], '', 'EVEN GATE'],
            [['U2'], '', 'ODD_GATE']
        ]
    )
})

test('Altium board BOM rows carry values and split by value', async () => {
    const rows = await loadBomRows(
        'neutral_board.PcbDoc',
        createNativePcbBuffer(PARTS)
    )

    assert.deepEqual(listByValue(rows), ROWS_BY_VALUE)
    // Descending reverses each type and keeps the types in place.
    assert.deepEqual(listByValue(rows, 'desc').slice(0, 4), [
        ['10k', ['R1', 'R3']],
        ['470', ['R2']],
        ['100nF', ['C1']],
        ['22pF', ['C2']]
    ])
})

test('Altium board parts without a comment stay without a value', async () => {
    const rows = await loadBomRows(
        'neutral_board.PcbDoc',
        createNativePcbBuffer([
            { designator: 'J1', footprint: 'PIN_ROW', comment: 'Comment' },
            { designator: 'J2', footprint: 'PIN_ROW' },
            { designator: 'R1', footprint: 'CHIP_SMALL', comment: '1k' }
        ])
    )

    assert.deepEqual(listByValue(rows), [
        ['1k', ['R1']],
        ['', ['J1', 'J2']]
    ])
})
