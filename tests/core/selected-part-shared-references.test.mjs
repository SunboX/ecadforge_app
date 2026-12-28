import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const [IN, OUT, GND, TOP] = FakePartDocuments.PINS
const BODY = FakePartDocuments.BODY

const SYMBOLS = [
    FakePartDocuments.symbol({
        name: 'DUO',
        units: [
            { body: BODY, pins: [IN] },
            { body: BODY, pins: [OUT] }
        ]
    }),
    FakePartDocuments.symbol({
        name: 'WHOLE',
        units: [{ body: BODY, pins: [IN, OUT] }]
    }),
    FakePartDocuments.symbol({
        name: 'OTHER',
        units: [{ body: BODY, pins: [GND, TOP] }]
    }),
    FakePartDocuments.symbol({
        name: 'FIRST',
        units: [{ body: BODY, pins: [IN] }]
    }),
    FakePartDocuments.symbol({
        name: 'PAIR',
        units: [
            { body: BODY, pins: [OUT] },
            { body: BODY, pins: [IN] }
        ]
    })
]

/**
 * Writes a sheet with parts beside each other.
 * @param {object[]} parts Symbols on the sheet.
 * @returns {string}
 */
function sheetOf(parts) {
    return FakePartDocuments.sheet(
        parts.map((part, index) => ({
            ...part,
            place: `(at ${50.8 + 50.8 * index} 63.5 0)`
        })),
        SYMBOLS
    )
}

/**
 * Opens a board with the part U1 and the sheets of the same project.
 * @param {...object[]} sheets Symbols on every sheet.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function openBoard(...sheets) {
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        ...Object.fromEntries(
            sheets.map((parts, index) => [
                `made/part-${index + 1}.kicad_sch`,
                sheetOf(parts)
            ])
        )
    })
}

/**
 * Exports the part U1 of a made-up sheet for KiCad.
 * @param {object[]} parts Symbols on the sheet, all with the reference U1.
 * @returns {Promise<string[]>} Value of every placed symbol behind the reference as KiCad shows it, sorted.
 */
async function shownParts(parts) {
    return shownIn(
        await FakePartDocuments.open({ 'made/part.kicad_sch': sheetOf(parts) }),
        { part: parts[0].reference }
    )
}

/**
 * Exports a part for KiCad.
 * @param {{ id: string, documentModel: object }[]} documents Opened documents.
 * @param {object} [options] Options of the export.
 * @returns {Promise<string[]>} Value of every placed symbol behind the reference as KiCad shows it, sorted.
 */
async function shownIn(documents, options) {
    const { paths, tree } = await FakePartDocuments.export(
        'kicad',
        documents,
        options
    )
    const sheet = tree(paths.find((path) => path.endsWith('.kicad_sch')))
    const counts = new Map(
        children(child(sheet, 'lib_symbols'), 'symbol').map((symbol) => [
            symbol[1],
            children(symbol, 'symbol').length
        ])
    )
    return children(sheet, 'symbol')
        .map((node) => {
            const field = (name) =>
                children(node, 'property').find((entry) => entry[1] === name)[2]
            const symbol =
                child(node, 'lib_name')?.[1] ??
                child(node, 'lib_id')[1].split(':').at(-1)
            // KiCad adds a letter to every symbol with several units.
            const letter =
                counts.get(symbol) > 1
                    ? String.fromCodePoint(64 + Number(child(node, 'unit')[1]))
                    : ''
            return field('Reference') + letter + ' ' + field('Value')
        })
        .toSorted()
}

test('another symbol with the same reference replaces no unit of the part', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'WHOLE', value: 'whole' },
            { symbol: 'DUO', unit: 2, value: 'second' },
            { symbol: 'DUO', unit: 1, value: 'first' }
        ]),
        ['U1 whole', 'U1A first', 'U1B second']
    )
})

test('a symbol with pins of its own stays beside the units', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'OTHER', value: 'other' },
            { symbol: 'DUO', unit: 1, value: 'first' },
            { symbol: 'DUO', unit: 2, value: 'second' }
        ]),
        ['U1 other', 'U1A first', 'U1B second']
    )
})

test('a unit that the sheet draws twice is exported once', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'DUO', unit: 2, value: 'second' },
            { symbol: 'DUO', unit: 2, value: 'again' },
            { symbol: 'DUO', unit: 1, value: 'first' }
        ]),
        ['U1A first', 'U1B second']
    )
})

test('symbols with one unit and a shared reference get no letters', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'WHOLE', value: 'whole' },
            { symbol: 'OTHER', value: 'other' }
        ]),
        ['U1 other', 'U1 whole']
    )
})

test('symbols with one unit stay when they repeat pins', async () => {
    const parts = [
        { symbol: 'WHOLE', value: 'whole' },
        { symbol: 'FIRST', value: 'first' },
        { symbol: 'WHOLE', value: 'another' }
    ]
    const expected = ['U1 another', 'U1 first', 'U1 whole']

    assert.deepEqual(await shownParts(parts), expected)
    const documents = await openBoard(parts)
    assert.deepEqual(await shownIn(documents), expected)
    assert.deepEqual(
        await shownIn(await FakePartDocuments.alone(documents)),
        expected
    )
})

test('a symbol that the sheet draws twice with the same fields is exported once', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'WHOLE', value: 'whole' },
            { symbol: 'WHOLE', value: 'whole' }
        ]),
        ['U1 whole']
    )
})

test('symbols that wait for their number are not one part', async () => {
    assert.deepEqual(
        await shownParts([
            { reference: 'U?', symbol: 'WHOLE', value: 'whole' },
            { reference: 'U?', symbol: 'WHOLE', value: 'another' },
            { reference: 'U?', symbol: 'FIRST', value: 'first' }
        ]),
        ['U? whole']
    )
})

test('two symbols with several units keep all of them', async () => {
    assert.deepEqual(
        await shownParts([
            { symbol: 'DUO', unit: 1, value: 'duo a' },
            { symbol: 'PAIR', unit: 2, value: 'pair b' },
            { symbol: 'PAIR', unit: 1, value: 'pair a' },
            { symbol: 'DUO', unit: 2, value: 'duo b' }
        ]),
        ['U1A duo a', 'U1A pair a', 'U1B duo b', 'U1B pair b']
    )
})

test('a unit on another sheet is found behind another symbol', async () => {
    const units = [
        { symbol: 'DUO', unit: 1, value: 'duo' },
        { symbol: 'DUO', unit: 2, value: 'duo' }
    ]
    const other = { symbol: 'OTHER', value: 'other' }

    for (const [first, second] of [units, units.toReversed()]) {
        assert.deepEqual(
            await shownIn(await openBoard([first], [other, second])),
            ['U1A duo', 'U1B duo']
        )
        assert.deepEqual(
            await shownIn(await openBoard([other, first], [second])),
            ['U1 other', 'U1A duo', 'U1B duo']
        )
    }
})

test('another symbol with the pins of a unit hides none on another sheet', async () => {
    assert.deepEqual(
        await shownIn(
            await openBoard(
                [
                    { symbol: 'WHOLE', value: 'whole' },
                    { symbol: 'DUO', unit: 1, value: 'duo' }
                ],
                [{ symbol: 'DUO', unit: 2, value: 'duo' }]
            )
        ),
        ['U1 whole', 'U1A duo', 'U1B duo']
    )
})

test('an Altium symbol has every pin once', async () => {
    const pinsFrom = async (...sheets) => {
        const documents = await openBoard(...sheets)
        const { paths, bytes } = await FakePartDocuments.export(
            'altium',
            documents
        )
        const library = paths.find((path) => path.endsWith('.SchLib'))
        return AltiumLibraryProbe.symbol(bytes(library))
            .pins.map(({ number }) => number)
            .toSorted()
    }

    assert.deepEqual(
        await pinsFrom([
            { symbol: 'WHOLE', value: 'whole' },
            { symbol: 'FIRST', value: 'first' },
            { symbol: 'OTHER', value: 'other' }
        ]),
        ['1', '2', '4', 'A3']
    )
    assert.deepEqual(
        await pinsFrom(
            [
                { symbol: 'WHOLE', value: 'whole' },
                { symbol: 'DUO', unit: 1, value: 'duo' }
            ],
            [{ symbol: 'DUO', unit: 2, value: 'duo' }]
        ),
        ['1', '2']
    )
})
