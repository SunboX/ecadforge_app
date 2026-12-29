import assert from 'node:assert/strict'
import test from 'node:test'
import { SelectedPartReferenceRows } from '../../src/core/SelectedPartReferenceRows.mjs'
import { SelectedPartRows } from '../../src/core/SelectedPartRows.mjs'
import { FakeAltiumParts } from '../helpers/FakeAltiumParts.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const FORMATS = ['kicad', 'altium', 'circuitjson']
const SHEET = 'made/channel.kicad_sch'
const BOARD = 'made/main.kicad_pcb'

/** Identifiers of symbols. */
const [FIRST, SECOND, THIRD] = ['b001', 'b002', 'b003'].map(
    (end) => '00000000-0000-4000-8000-00000000' + end
)

/**
 * Describes a part whose value and footprint tell nothing.
 * @param {string} reference Reference.
 * @param {string} symbol Name of the symbol.
 * @param {string} [id] Identifier of the symbol.
 * @param {[string, string, string?][]} [uses] Uses of the symbol.
 * @returns {import('../helpers/FakeDesign.mjs').FakePart}
 */
const part = (reference, symbol, id, uses) => ({
    reference,
    symbol,
    id,
    value: '1k',
    footprint: 'LAND',
    uses
})

/** A symbol with two units of two pins each. */
const PAIR = FakePartDocuments.symbol({
    name: 'PAIR',
    units: [
        ['1', '2'],
        ['3', '4']
    ].map((numbers) => ({
        pins: numbers.map((number, place) => [
            number,
            'N' + number,
            -7.62,
            -2.54 * place,
            0,
            2.54
        ])
    }))
})

/**
 * Writes a sheet with units of `U11`.
 * @param {...[number, string]} units Numbers and identifiers of the units.
 * @returns {string}
 */
const pairSheet = (...units) =>
    FakePartDocuments.sheet(
        units.map(([unit, id]) => ({
            reference: 'U11',
            symbol: 'PAIR',
            unit,
            id,
            place: `(at ${50.8 * unit} 63.5 0)`
        })),
        [PAIR]
    )

/**
 * Exports a part of opened files.
 * @param {{ [path: string]: string | Uint8Array }} files Contents by their path.
 * @param {string} reference Reference of the part.
 * @param {string} [format] Target format.
 * @returns {Promise<{ symbol: string, name: string, pins: string[][], texts: string }>} Status of the symbol, its name, the numbers of the pins of each unit, and all texts in the archive.
 */
async function exportOf(files, reference, format = 'kicad') {
    const documents = await FakePartDocuments.open(files)
    const board = documents.find(({ documentModel }) =>
        /pcb/iu.test(documentModel.source.fileType)
    )
    const { manifest, paths, bytes, text, tree } =
        await FakePartDocuments.export(format, documents, {
            active: board.documentModel.source.fileName,
            part: reference
        })
    const library = paths.find((path) => path.endsWith('.kicad_sym'))
    return {
        symbol: manifest.status.symbol,
        name: library && /\(symbol "([^"]+)"/u.exec(text(library))[1],
        pins:
            library &&
            FakePartDocuments.pinsOf(tree(library)).map((pins) =>
                pins.map(([number]) => number)
            ),
        // Some records of Altium write their texts with two bytes per letter.
        texts: paths
            .map((path) => Buffer.from(bytes(path)).toString('latin1'))
            .join('\n')
            .replaceAll('\0', '')
    }
}

test('every use of a repeated KiCad sheet exports its own symbol', async () => {
    const uses = [
        ['made', 'U11', '/a'],
        ['made', 'U21', '/b']
    ]
    const own = (reference) => part(reference, 'OWN', FIRST)
    for (const [age, stated] of [
        ['with uses', uses],
        ['older than uses', undefined]
    ]) {
        const files = {
            [SHEET]: FakeDesign.sheet([
                part('U5', 'NEXT', SECOND),
                part('U11', 'OWN', FIRST, stated)
            ]),
            [BOARD]: FakeDesign.board([
                own('U11'),
                own('U21'),
                part('U5', 'NEXT', SECOND)
            ])
        }
        for (const [reference, other] of [
            ['U11', 'U21'],
            ['U21', 'U11']
        ]) {
            for (const format of FORMATS) {
                const { symbol, name, texts } = await exportOf(
                    files,
                    reference,
                    format
                )
                const label = [age, reference, format].join(', ')
                assert.equal(symbol, 'exported', label)
                if (name) assert.equal(name, 'OWN', label)
                assert.ok(texts.includes(reference), label)
                assert.ok(!texts.includes(other), label)
            }
        }
    }
})

test('every channel of an Altium sheet exports its own symbol', async () => {
    const files = {
        'made/channel.SchDoc': FakeAltiumParts.sheet([
            { reference: 'R5', symbol: 'NEXT', value: '2k', id: 'NEXTPART' },
            { reference: 'R7', symbol: 'OWN', value: '1k', id: 'OWNPARTX' }
        ]),
        'made/main.PcbDoc': FakeAltiumParts.board(
            ['R7_A', 'R7_B'].map((reference) => ({
                reference,
                value: '1k',
                id: 'OWNPARTX',
                pads: ['1', '2']
            }))
        )
    }
    for (const format of FORMATS) {
        const { symbol, name, texts } = await exportOf(files, 'R7_B', format)
        assert.equal(symbol, 'exported', format)
        // KiCad gets the value as the name of an Altium symbol.
        if (name) assert.equal(name, '1k', format)
        assert.ok(texts.includes('R7_B'), format)
        assert.ok(!/(?<![A-Z\d])R7(?!_B)/u.test(texts), format)
    }
})

test('a part of a repeated sheet brings all units of its symbol', async () => {
    const pads = FakeDesign.numbers(4)
    const board = FakeDesign.board(
        ['U11', 'U21'].map((reference) => ({
            // KiCad names one of the units, here the second.
            ...part(reference, 'PAIR', SECOND),
            pads
        }))
    )
    for (const [label, sheets] of [
        ['one sheet', { [SHEET]: pairSheet([1, FIRST], [2, SECOND]) }],
        [
            'two sheets',
            {
                'made/another.kicad_sch': pairSheet([1, FIRST]),
                [SHEET]: pairSheet([2, SECOND])
            }
        ]
    ]) {
        const { symbol, name, pins, texts } = await exportOf(
            { ...sheets, [BOARD]: board },
            'U21'
        )
        assert.equal(symbol, 'exported', label)
        assert.equal(name, 'PAIR', label)
        assert.deepEqual(pins.flat().sort(), pads, label)
        assert.ok(!texts.includes('U11'), label)
    }
})

test('every use finds the units of a symbol in the order of the sheet', async () => {
    const documents = await FakePartDocuments.open({
        [SHEET]: pairSheet([1, FIRST], [2, SECOND]),
        [BOARD]: FakeDesign.board(
            ['U11', 'U21'].map((reference) => part(reference, 'PAIR', SECOND))
        )
    })
    const [sheet, board] = [/sch/iu, /pcb/iu].map(
        (type) =>
            documents.find(({ documentModel }) =>
                type.test(documentModel.source.fileType)
            ).documentModel
    )
    const drawn = (reference, dropped) =>
        SelectedPartRows.find([board, sheet], reference, dropped).drawings.map(
            ({ component }) => component.schematic_component_id
        )

    assert.equal(drawn('U11').length, 2)
    assert.deepEqual(drawn('U21'), drawn('U11'))
    // Also from a file that the design shows no more.
    assert.deepEqual(drawn('U21', new Set([sheet])), drawn('U11'))
})

test('a sheet without numbers lends each part the symbol that the board names', async () => {
    // Before KiCad 7, only the root sheet kept the references of all uses.
    const files = {
        [SHEET]: FakeDesign.sheet([
            part('D?', 'RED', FIRST),
            part('D?', 'GREEN', SECOND),
            part('D?', 'BLUE', THIRD)
        ]),
        [BOARD]: FakeDesign.board([
            part('D1', 'BLUE', THIRD),
            part('D2', 'GREEN', SECOND),
            part('D3', 'NONE')
        ])
    }

    assert.equal((await exportOf(files, 'D1')).name, 'BLUE')
    assert.equal((await exportOf(files, 'D2')).name, 'GREEN')
    // A footprint that names no symbol could belong to any of them.
    assert.equal((await exportOf(files, 'D3')).symbol, 'generated')
    for (const format of FORMATS) {
        const { texts } = await exportOf(files, 'D2', format)
        assert.ok(texts.includes('D2'), format)
        // An Altium library keeps the place of the number open.
        assert.ok(!/D\?(?!\|Name=Designator)/u.test(texts), format)
    }
})

test('the reference goes before a symbol that a copied footprint names', async () => {
    // Copies of a footprint keep the id of the part that they come from.
    const files = {
        [SHEET]: FakeDesign.sheet([
            part('R1', 'FROM', FIRST),
            part('R2', 'OWN', SECOND)
        ]),
        [BOARD]: FakeDesign.board([
            part('R1', 'FROM', FIRST),
            part('R2', 'OWN', FIRST),
            part('R3', 'FROM', FIRST)
        ])
    }

    assert.equal((await exportOf(files, 'R2')).name, 'OWN')
    // No sheet knows the third one, but it still is what it was copied from.
    assert.equal((await exportOf(files, 'R3')).name, 'FROM')
})

test('a sheet in use lends its symbol before one that was left behind', async () => {
    const rootId = '00000000-0000-4000-8000-00000000a001'
    const place = `/${rootId}/${FakeNetDesign.symbolId(0)}`
    const gone = `/${rootId}/00000000-0000-4000-8000-00000000dead`
    const main = FakeNetDesign.withId(
        FakeNetDesign.sheet(
            [],
            [],
            [{ place: 1, name: 'part', file: 'channel.kicad_sch', entries: {} }]
        ),
        rootId
    )
    const old = FakeDesign.sheet([
        part('U21', 'BEFORE', SECOND, [['made', 'U21', gone]]),
        part('U31', 'OLD', THIRD, [['made', 'U31', gone]]),
        part('U11', 'BEFORE', FIRST, [['made', 'U11', gone]])
    ])
    const files = {
        'made/before.kicad_sch': old,
        'made/main.kicad_sch': main,
        [SHEET]: FakeDesign.sheet([
            part('U11', 'NOW', FIRST, [['made', 'U11', place]])
        ]),
        [BOARD]: FakeDesign.board([
            part('U21', 'NOW', FIRST),
            part('U41', 'OLD', THIRD)
        ])
    }

    // The file that was left behind has the reference of another part.
    assert.equal((await exportOf(files, 'U21')).name, 'NOW')
    // Only that file still draws the symbol of this part.
    const { name, texts } = await exportOf(files, 'U41')
    assert.equal(name, 'OLD')
    assert.ok(!texts.includes('U31'))
})

test('only the reference changes in the rows of a symbol', () => {
    const component = {
        type: 'schematic_component',
        schematic_component_id: 'drawn',
        metadata: {
            kicad_symbol: {
                unit: 1,
                properties: {
                    Reference: { value: 'U1', at: { x: 1, y: 2 } },
                    Value: { value: 'U1' }
                }
            }
        }
    }
    const text = (content, more = {}) => ({
        type: 'schematic_text',
        schematic_component_id: 'drawn',
        text: content,
        ...more
    })
    const renamed = (rows, name) =>
        SelectedPartReferenceRows.renamed(
            rows,
            [{ source: { name }, component }],
            'U9'
        )

    const [symbol] = renamed([component], 'U1')
    assert.deepEqual(symbol.metadata.kicad_symbol, {
        unit: 1,
        properties: {
            Reference: { value: 'U9', at: { x: 1, y: 2 } },
            Value: { value: 'U1' }
        }
    })
    assert.equal(
        component.metadata.kicad_symbol.properties.Reference.value,
        'U1'
    )

    for (const [name, row, expected] of [
        ['U1', text('U1'), 'U9'],
        ['U1', text('U1B'), 'U9B'],
        ['U1', text('U1', { source_text_kind: 'Reference' }), 'U9'],
        ['U1', text('U1', { source_text_kind: 'Value' }), 'U1'],
        ['U1', text('U12'), 'U12'],
        ['U1', text('NOTE'), 'NOTE'],
        ['U1', text('U1', { schematic_component_id: 'other' }), 'U1'],
        ['U?', text('U?'), 'U9'],
        ['U', text('U'), 'U9'],
        ['U', text('USB'), 'USB']
    ]) {
        assert.equal(renamed([row], name)[0].text, expected, row.text)
    }

    const rows = [component, text('U9')]
    assert.equal(renamed(rows, 'U9'), rows)
})
