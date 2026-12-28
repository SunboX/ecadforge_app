import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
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
    })
]

/**
 * Exports the part U1 of a made-up sheet for KiCad.
 * @param {object[]} parts Symbols on the sheet, all with the reference U1.
 * @returns {Promise<string[]>} Value of every placed symbol behind the reference as KiCad shows it, sorted.
 */
async function shownParts(parts) {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_sch': FakePartDocuments.sheet(
            parts.map((part, index) => ({
                ...part,
                place: `(at ${50.8 + 50.8 * index} 63.5 0)`
            })),
            SYMBOLS
        )
    })
    const { paths, tree } = await FakePartDocuments.export('kicad', documents)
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
        ['U1A first', 'U1B second']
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
