import assert from 'node:assert/strict'
import test from 'node:test'
import { ManufacturingService } from 'circuitjson-toolkit/manufacturing'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

/**
 * Writes a field that states the number of a manufacturer.
 * @param {string} number Part number.
 * @returns {string} KiCad property.
 */
function partNumber(number) {
    return `(property "MPN" "${number}" (at 0 0 0))`
}

/**
 * Opens one board.
 * @param {string} name File name.
 * @param {string | Uint8Array} content Content of the board.
 * @returns {Promise<object>} Document of the board.
 */
async function openBoard(name, content) {
    const [{ documentModel }] = await FakePartDocuments.open({
        [name]: content
    })
    return documentModel
}

/**
 * Exports the placement file of a board and reads two of its columns.
 * @param {object} documentModel Document of the board.
 * @returns {string[][]} Designator and manufacturer number of every part.
 */
function placedNumbers(documentModel) {
    const { data } = ManufacturingService.export(documentModel, {
        id: 'pick-place-csv'
    })
    const [head, ...rows] = new TextDecoder()
        .decode(data)
        .trim()
        .split(/\r?\n/u)
        .map((line) => line.split(','))
    const column = head.indexOf('Manufacturer Part Number')

    assert.ok(column > 0)
    return rows.map((row) => [row[0], row[column]])
}

test('a KiCad placement file states real manufacturer numbers only', async () => {
    const board = await openBoard(
        'made.kicad_pcb',
        FakePartDocuments.board([
            FakePartDocuments.footprint({ reference: 'U1' }),
            FakePartDocuments.footprint({
                reference: 'U2',
                x: 80,
                more: partNumber('MADE-1')
            })
        ])
    )

    assert.deepEqual(placedNumbers(board), [
        ['U1', ''],
        ['U2', 'MADE-1']
    ])
    // Lists still tell where a part without a number comes from.
    assert.deepEqual(
        EcadDocumentComponents.resolve(board).map(({ source, mpn }) => [
            source,
            mpn
        ]),
        [
            ['Made:LAND', ''],
            ['MADE-1', 'MADE-1']
        ]
    )
    assert.deepEqual(
        EcadDocumentBom.resolve(board).map(({ source }) => source),
        ['Made:LAND', 'MADE-1']
    )
})

test('an Altium placement file does not state the library entry', async () => {
    const board = await openBoard(
        'made.PcbDoc',
        new Uint8Array(
            createNativePcbBuffer([
                { designator: 'R1', footprint: 'CHIP_SMALL', comment: '10k' }
            ])
        )
    )

    assert.deepEqual(placedNumbers(board), [['R1', '']])
    assert.equal(
        EcadDocumentComponents.resolve(board)[0].source,
        'GENERIC_PART'
    )
    assert.equal(EcadDocumentBom.resolve(board)[0].source, 'GENERIC_PART')
})

test('a number on one sheet does not part the units of a symbol', async () => {
    const units = [
        { body: FakePartDocuments.BODY, pins: [['1', 'A', -7.62, 0, 0, 2.54]] },
        { body: FakePartDocuments.BODY, pins: [['2', 'B', 7.62, 0, 180, 2.54]] }
    ]
    const symbols = [FakePartDocuments.symbol({ units })]
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet(
            [{ unit: 1, more: partNumber('MADE-1') }],
            symbols
        ),
        'made/second.kicad_sch': FakePartDocuments.sheet([{ unit: 2 }], symbols)
    })
    const library = (await FakePartDocuments.export('kicad', documents)).tree(
        'kicad/LAND.kicad_sym'
    )

    assert.deepEqual(
        FakePartDocuments.pinsOf(library),
        units.map(({ pins }) => pins)
    )
    // The symbol is named after its library entry, not after the number.
    assert.equal(library.find((node) => node[0] === 'symbol')[1], 'UNEVEN')
})
