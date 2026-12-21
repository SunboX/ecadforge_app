import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadBomRowSearchIndex } from '../../src/core/ecad/EcadBomRowSearchIndex.mjs'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadPartSearchIndex } from '../../src/core/ecad/EcadPartSearchIndex.mjs'
import { EcadPartSearchMatcher } from '../../src/core/ecad/EcadPartSearchMatcher.mjs'

const EFFECTS = '(effects (font (size 1.27 1.27)) (hide yes))'

/**
 * Writes the properties of a fake symbol.
 * @param {Record<string, string>} properties Values by property name.
 * @returns {string}
 */
function propertyList(properties) {
    return Object.entries(properties)
        .map(
            ([name, value]) =>
                `(property "${name}" "${value}" (at 0 0 0) ${EFFECTS})`
        )
        .join(' ')
}

/**
 * Writes one unit of a fake library symbol with a single pin.
 * @param {number} unit Unit number.
 * @returns {string}
 */
function libraryUnit(unit) {
    return `(symbol "PART_${unit}_1" (rectangle (start -5 5) (end 5 -5)
        (stroke (width 0.2) (type default)) (fill (type none)))
        (pin passive line (at -7.5 0 0) (length 2.5)
            (name "P${unit}" ${EFFECTS}) (number "${unit}" ${EFFECTS})))`
}

/**
 * Opens a fake KiCad sheet the way the app does.
 * @param {{ reference: string, unit?: number, properties?: Record<string, string> }[]} symbols Placed symbols.
 * @returns {Promise<object>}
 */
async function open(symbols) {
    const library = `(symbol "Fake:PART" (in_bom yes) (on_board yes)
        ${propertyList({ Reference: 'X', Value: 'PART' })}
        ${libraryUnit(1)} ${libraryUnit(2)})`
    const placed = symbols.map(
        ({ reference, unit = 1, properties = {} }, index) =>
            `(symbol (lib_id "Fake:PART") (at ${40 + index * 25} 60 0)
                (unit ${unit}) (in_bom yes) (on_board yes) (dnp no)
                (uuid "00000000-0000-0000-0000-00000000010${index}")
                ${propertyList({
                    Reference: reference,
                    Value: 'PART',
                    ...properties
                })})`
    )
    const source = `(kicad_sch (version 20250114) (generator "fake")
        (uuid "00000000-0000-0000-0000-000000000001") (paper "A4")
        (lib_symbols ${library}) ${placed.join('\n')})`
    const { documents } = await EcadParserService.parseEntries(
        [
            {
                name: 'fake.kicad_sch',
                buffer: new TextEncoder().encode(source).buffer
            }
        ],
        { worker: false }
    )
    return documents[0]
}

/**
 * Returns the designators of the BOM rows a query finds.
 * @param {object} document Loaded document.
 * @param {string} query Search query.
 * @returns {string[][]}
 */
function foundRows(document, query) {
    const rows = EcadDocumentBom.resolve(document)
    const index = EcadBomRowSearchIndex.build(document, rows)
    const kept = EcadPartSearchMatcher.select(
        rows.map((row) => index.get(row)),
        query
    )
    return rows
        .filter((row, position) => kept[position])
        .map((row) => row.designators)
}

test('KiCad sheets find their parts by hidden symbol properties', async () => {
    const document = await open([
        { reference: 'X1', properties: { LCSC: 'C900001' } },
        { reference: 'X2', properties: { 'House Number': '0012345678' } },
        { reference: 'X3' }
    ])
    const parts = EcadPartSearchIndex.build(document)

    assert.ok(parts.get('X1').has('c900001'))
    assert.ok(parts.get('X2').has('0012345678'))
    assert.ok(!parts.get('X3').has('c900001'))
    assert.ok(foundRows(document, 'c900001').flat().includes('X1'))
    assert.ok(foundRows(document, '0012345678').flat().includes('X2'))
    assert.deepEqual(foundRows(document, 'c900009'), [])
})

test('KiCad sheets list parts with other manufacturer numbers in own BOM rows', async () => {
    const document = await open([
        { reference: 'X1', properties: { MPN: 'FAKE-A' } },
        { reference: 'X2', properties: { MPN: 'FAKE-A' } },
        { reference: 'X3', properties: { MPN: 'FAKE-B' } }
    ])

    assert.deepEqual(foundRows(document, 'fake-a'), [['X1', 'X2']])
    assert.deepEqual(foundRows(document, 'fake-b'), [['X3']])
})

test('KiCad sheets count a part of several units once with the property of any unit', async () => {
    const document = await open([
        { reference: 'X1', unit: 1, properties: { MPN: '' } },
        { reference: 'X1', unit: 2, properties: { MPN: 'FAKE-C' } }
    ])

    assert.deepEqual(foundRows(document, 'fake-c'), [['X1']])
    assert.equal(EcadDocumentBom.resolve(document)[0].quantity, 1)
})
