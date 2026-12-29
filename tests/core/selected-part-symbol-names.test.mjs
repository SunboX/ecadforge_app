import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const [IN, OUT, GND] = FakePartDocuments.PINS
const BODY = FakePartDocuments.BODY

/**
 * Writes a library symbol whose units have one pin each.
 * @param {string} name Name of the symbol.
 * @param {...Array} pins Pins of the units.
 * @returns {string}
 */
function symbolOf(name, ...pins) {
    return FakePartDocuments.symbol({
        name,
        units: pins.map((pin) => ({ body: BODY, pins: [pin] }))
    })
}

const SYMBOLS = [
    symbolOf('ONE', IN),
    symbolOf('TWO', OUT),
    symbolOf('ONE_1', GND),
    symbolOf('AND{slash}OR', GND),
    symbolOf('DUO', IN, OUT),
    symbolOf('PAIR', OUT, IN)
]

/**
 * Writes a sheet with parts beside each other.
 * @param {object[]} parts Symbols on the sheet, with the reference U1.
 * @returns {string}
 */
function sheetOf(parts) {
    return FakePartDocuments.sheet(
        parts.map((part, index) => ({
            place: `(at ${50.8 + 50.8 * index} 63.5 0)`,
            ...part
        })),
        SYMBOLS
    )
}

/**
 * Lists the symbols of an exported KiCad part. It also checks that library and
 * sheet hold the same ones, and that every placed symbol shows one of them.
 * @param {{ id: string, documentModel: object }[]} documents Opened documents.
 * @returns {Promise<{ names: string[], shown: Record<string, string> }>} Names in the library, and name by value of the placed symbols.
 */
async function kicadNames(documents) {
    const { paths, tree } = await FakePartDocuments.export('kicad', documents)
    const file = (ending) => tree(paths.find((path) => path.endsWith(ending)))
    const names = (node) => children(node, 'symbol').map(([, name]) => name)
    const sheet = file('.kicad_sch')
    const library = names(file('.kicad_sym'))

    assert.deepEqual(names(child(sheet, 'lib_symbols')), library)
    assert.equal(new Set(library).size, library.length)
    const shown = children(sheet, 'symbol').map((node) => {
        const name = child(node, 'lib_id')[1].split(':').at(-1)
        assert.equal(child(node, 'lib_name')?.[1] ?? name, name)
        assert.ok(library.includes(name))
        const value = children(node, 'property').find(
            (field) => field[1] === 'Value'
        )[2]
        return [value, name]
    })
    return { names: library, shown: Object.fromEntries(shown) }
}

/**
 * Exports U1 of a made-up sheet for KiCad.
 * @param {object[]} parts Symbols on the sheet.
 * @returns {Promise<{ names: string[], shown: Record<string, string> }>}
 */
async function namesOf(parts) {
    return kicadNames(
        await FakePartDocuments.open({ 'made/part.kicad_sch': sheetOf(parts) })
    )
}

test('symbols with the same reference keep their own names', async () => {
    const parts = [
        { symbol: 'ONE', value: 'first' },
        { symbol: 'TWO', value: 'second' },
        { symbol: 'AND{slash}OR', value: 'third' }
    ]
    const shown = { first: 'ONE', second: 'TWO', third: 'AND{slash}OR' }

    assert.deepEqual(await namesOf(parts), {
        names: ['ONE', 'TWO', 'AND{slash}OR'],
        shown
    })
    assert.deepEqual((await namesOf(parts.toReversed())).shown, shown)
})

test('the names are the same after an export as CircuitJSON', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_sch': sheetOf([
            { symbol: 'ONE', value: 'first' },
            { symbol: 'TWO', value: 'second' }
        ])
    })

    assert.deepEqual(
        await kicadNames(await FakePartDocuments.alone(documents)),
        await kicadNames(documents)
    )
})

test('one symbol with several values stands once in the library', async () => {
    assert.deepEqual(
        await namesOf([
            { symbol: 'ONE', value: 'first' },
            { symbol: 'TWO', value: 'second' },
            { symbol: 'ONE', value: 'third' }
        ]),
        {
            names: ['ONE', 'TWO'],
            shown: { first: 'ONE', second: 'TWO', third: 'ONE' }
        }
    )
})

test('a made-up name takes that of no other symbol', async () => {
    const { names, shown } = await namesOf([
        { symbol: 'ONE', value: 'plain' },
        {
            symbol: 'ONE',
            value: 'mirrored',
            place: '(at 101.6 63.5 0) (mirror x)'
        },
        { symbol: 'ONE_1', value: 'other' }
    ])

    assert.equal(shown.plain, 'ONE')
    assert.notEqual(shown.other, shown.mirrored)
    assert.ok(shown.other.startsWith('ONE_1'))
    assert.equal(names.length, new Set(Object.values(shown)).size)
})

test('units keep the name of their symbol, also beside another one', async () => {
    const { names, shown } = await namesOf([
        { symbol: 'TWO', value: 'other' },
        { symbol: 'DUO', unit: 1, value: 'duo a' },
        { symbol: 'PAIR', unit: 2, value: 'pair b' },
        { symbol: 'PAIR', unit: 1, value: 'pair a' },
        { symbol: 'DUO', unit: 2, value: 'duo b' }
    ])

    assert.deepEqual(names.toSorted(), ['DUO', 'PAIR', 'TWO'])
    assert.deepEqual(shown, {
        other: 'TWO',
        'duo a': 'DUO',
        'duo b': 'DUO',
        'pair a': 'PAIR',
        'pair b': 'PAIR'
    })
})

test('a unit from another sheet has the name of its symbol', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part-1.kicad_sch': sheetOf([
            { symbol: 'ONE_1', value: 'other' },
            { symbol: 'DUO', unit: 1, value: 'duo' }
        ]),
        'made/part-2.kicad_sch': sheetOf([
            { symbol: 'TWO', value: 'foreign' },
            { symbol: 'DUO', unit: 2, value: 'duo' }
        ])
    })

    assert.deepEqual((await kicadNames(documents)).shown, {
        other: 'ONE_1',
        duo: 'DUO'
    })
})

test('a part without a sheet gets the name of the export', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board()
    })

    assert.deepEqual((await kicadNames(documents)).names, ['LAND'])
})

test('an Altium symbol has the name of the symbol it shows', async () => {
    const { paths, bytes } = await FakePartDocuments.export(
        'altium',
        await FakePartDocuments.open({
            'made/part.kicad_sch': sheetOf([
                { symbol: 'ONE', value: 'single' },
                { symbol: 'DUO', unit: 1, value: 'duo a' },
                { symbol: 'DUO', unit: 2, value: 'duo b' }
            ])
        })
    )
    const { records } = AltiumLibraryProbe.symbol(
        bytes(paths.find((path) => path.endsWith('.SchLib')))
    )
    const names = records.map((record) => record.LibReference).filter(Boolean)

    assert.deepEqual(names, ['DUO'])
})
