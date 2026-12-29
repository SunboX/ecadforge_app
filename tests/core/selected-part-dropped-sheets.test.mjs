import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MAIN = 'made/main.kicad_sch'
const USED = 'made/used.kicad_sch'
const OLD = 'made/before.kicad_sch'
const BOARD = 'made/main.kicad_pcb'

const ROOT_ID = '00000000-0000-4000-8000-00000000a001'
const PLACE = `/${ROOT_ID}/${FakeNetDesign.symbolId(0)}`
const GONE = `/${ROOT_ID}/00000000-0000-4000-8000-00000000dead`

/** Identifiers of two symbols, and one that no sheet draws. */
const [NOW, BEFORE, NOWHERE] = ['b001', 'b002', 'b003'].map(
    (end) => '00000000-0000-4000-8000-00000000' + end
)

/**
 * Describes a part whose value and footprint tell nothing.
 * @param {string} symbol Name of the symbol.
 * @param {string} id Identifier of the symbol.
 * @param {string} [reference] Reference.
 * @returns {import('../helpers/FakeDesign.mjs').FakePart}
 */
const part = (symbol, id, reference = 'U1') => ({
    reference,
    symbol,
    id,
    value: '1k',
    footprint: 'LAND'
})

/**
 * Writes a sheet of a design.
 * @param {string} path Place where the design shows the sheet.
 * @param {...import('../helpers/FakeDesign.mjs').FakePart} parts Parts on it.
 * @returns {string}
 */
const sheet = (path, ...parts) =>
    FakeDesign.sheet(
        parts.map((one) => ({ ...one, uses: [['made', one.reference, path]] }))
    )

/**
 * Writes the root sheet, which shows one other sheet.
 * @param {string} [file] File of that sheet.
 * @returns {string}
 */
const main = (file = 'used.kicad_sch') =>
    FakeNetDesign.withId(
        FakeNetDesign.sheet(
            [],
            [],
            [{ place: 1, name: 'part', file, entries: {} }]
        ),
        ROOT_ID
    )

/**
 * Tells what the KiCad export of `U1` takes its symbol and footprint from.
 * @param {{ [path: string]: string }} files Contents by their path.
 * @param {string} [active] Path of the shown document.
 * @returns {Promise<{ symbol: string, footprint: string, name: string }>} Status of both, and the name of the symbol.
 */
async function sourcesOf(files, active = BOARD) {
    const { manifest, paths, text } = await FakePartDocuments.export(
        'kicad',
        await FakePartDocuments.open(files),
        { active }
    )
    const library = paths.find((path) => path.endsWith('.kicad_sym'))
    return {
        symbol: manifest.status.symbol,
        footprint: manifest.status.footprint,
        name: /\(symbol "([^"]+)"/u.exec(text(library))[1]
    }
}

test('a part takes its symbol from the sheet that the design shows', async () => {
    // The file that was left behind comes first and looks the same.
    assert.deepEqual(
        await sourcesOf({
            [OLD]: sheet(GONE, part('BEFORE', BEFORE)),
            [MAIN]: main(),
            [USED]: sheet(PLACE, part('NOW', NOW)),
            [BOARD]: FakeDesign.board([part('NOW', NOW)])
        }),
        { symbol: 'exported', footprint: 'exported', name: 'NOW' }
    )
})

test('a part gets no symbol of a sheet that the design shows no more', async () => {
    const files = {
        [OLD]: sheet(GONE, part('BEFORE', BEFORE)),
        [MAIN]: main(),
        [USED]: sheet(PLACE, part('NOW', NOW, 'U2'))
    }
    // A board that names no symbol does not prove that it is the same one, and
    // no sheet draws the other one.
    for (const id of [undefined, NOWHERE]) {
        const { symbol, footprint } = await sourcesOf({
            ...files,
            [BOARD]: FakeDesign.board([part('NOW', id)])
        })
        assert.equal(symbol, 'generated')
        assert.equal(footprint, 'exported')
    }
    // The sheet in use draws the symbol of the board under a new reference.
    assert.deepEqual(
        await sourcesOf({
            ...files,
            [BOARD]: FakeDesign.board([part('NOW', NOW)])
        }),
        { symbol: 'exported', footprint: 'exported', name: 'NOW' }
    )
})

test('a sheet that was left behind serves a board that still has its symbols', async () => {
    const files = {
        [OLD]: sheet(GONE, part('BEFORE', BEFORE)),
        [MAIN]: main(),
        [USED]: sheet(PLACE, part('NOW', NOW, 'U2')),
        [BOARD]: FakeDesign.board([part('BEFORE', BEFORE)])
    }
    const own = { symbol: 'exported', footprint: 'exported', name: 'BEFORE' }

    assert.deepEqual(await sourcesOf(files), own)
    assert.deepEqual(await sourcesOf(files, OLD), own)

    // The symbol moved to another sheet, where it has changed since.
    const moved = { ...files, [USED]: sheet(PLACE, part('NOW', BEFORE)) }
    assert.deepEqual(await sourcesOf(moved), { ...own, name: 'NOW' })
    assert.deepEqual(await sourcesOf(moved, OLD), own)
})

test('a part selected on a sheet that was left behind keeps to itself', async () => {
    assert.deepEqual(
        await sourcesOf(
            {
                [OLD]: sheet(GONE, part('BEFORE', BEFORE)),
                [MAIN]: main(),
                [USED]: sheet(PLACE, part('NOW', NOW)),
                [BOARD]: FakeDesign.board([part('NOW', NOW)])
            },
            OLD
        ),
        { symbol: 'exported', footprint: 'missing', name: 'BEFORE' }
    )
})

test('a sheet lends its symbols as long as nothing proves that it is not shown', async () => {
    const files = {
        [OLD]: sheet(PLACE, part('OWN', BEFORE)),
        [BOARD]: FakeDesign.board([part('OWN', NOW)])
    }
    for (const [reason, more] of [
        ['the root sheet is not open', {}],
        ['the design shows it', { [MAIN]: main('before.kicad_sch') }]
    ]) {
        assert.equal(
            (await sourcesOf({ ...files, ...more })).name,
            'OWN',
            reason
        )
    }
})

test('a symbol that the board names stays when all else has changed', async () => {
    const own = { ...part('OWN', NOW), pins: FakeDesign.numbers(4) }
    const changed = {
        ...own,
        value: 'QX4711',
        footprint: 'BLOCK',
        pads: FakeDesign.numbers(4, 'A')
    }
    const symbolOf = async (board) =>
        (
            await sourcesOf({
                [MAIN]: FakeDesign.sheet([own]),
                [BOARD]: FakeDesign.board([board])
            })
        ).symbol

    assert.equal(await symbolOf(changed), 'exported')
    assert.equal(await symbolOf({ ...changed, id: BEFORE }), 'generated')
})
