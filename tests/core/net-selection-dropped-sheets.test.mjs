import assert from 'node:assert/strict'
import test from 'node:test'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'

const MAIN = 'made/main.kicad_sch'
const USED = 'made/used.kicad_sch'
const OLD = 'made/old.kicad_sch'
const BOARD = 'made/main.kicad_pcb'

const ROOT_ID = '00000000-0000-4000-8000-00000000a001'
const PLACE = `/${ROOT_ID}/${FakeNetDesign.symbolId(0)}`
const GONE = `/${ROOT_ID}/00000000-0000-4000-8000-00000000dead`

/**
 * Describes parts with four pins.
 * @param {[string, string][][]} uses Reference and path of every use, for each part.
 * @returns {import('../helpers/FakeDesign.mjs').FakePart[]}
 */
const parts = (...uses) =>
    uses.map((places) => ({
        reference: places[0][0],
        value: '1k',
        pins: FakeDesign.numbers(4),
        uses: places.map(([reference, path]) => ['made', reference, path])
    }))

/**
 * Writes the root sheet with symbols for other sheets.
 * @param {...string} files Files of these sheets.
 * @returns {string}
 */
const main = (...files) =>
    FakeNetDesign.withId(
        FakeNetDesign.sheet(
            parts([['J1', '/' + ROOT_ID]]),
            [],
            files.map((file, index) => ({
                place: index + 1,
                name: 'part' + index,
                file,
                entries: {}
            }))
        ),
        ROOT_ID
    )

/**
 * Writes a sheet with two parts and two nets.
 * @param {string} path Place where the design shows the sheet.
 * @param {string} name Name of the net at the first pins. The other one has none.
 * @returns {string}
 */
const pair = (path, name) =>
    FakeNetDesign.sheet(parts([['R1', path]], [['R2', path]]), [
        { pin: '1', parts: [0, 1], name },
        { pin: '2', parts: [0, 1] }
    ])

/**
 * Writes the board. By now, other nets connect the parts of the old sheet.
 * @returns {string}
 */
const board = () =>
    FakeNetDesign.board(parts([['R1']], [['R2']], [['J1']]), {
        '/part0/NOW': ['R1.1', 'R2.1'],
        'Net-(R1-Pad2)': ['R1.2', 'R2.2'],
        '/SUPPLY': ['J1.1']
    })

/**
 * Selects a net in one of the open documents.
 * @param {{ id: string, documentModel: object }[]} documents Documents.
 * @param {string} id Document.
 * @param {string} key Net.
 * @returns {{ [documentId: string]: string }} Selected nets.
 */
const select = (documents, id, key) =>
    NetSelectionModel.withSessionSelection({}, documents, id, key)

test('a sheet that the design shows no more does not find nets by its parts', async () => {
    for (const [reason, path] of [
        ['the sheet symbol is deleted', GONE],
        ['the sheet symbol names another file', PLACE]
    ]) {
        const documents = await FakeNetDesign.open({
            [MAIN]: main('used.kicad_sch'),
            [USED]: pair(PLACE, 'NOW'),
            [OLD]: pair(path, 'BEFORE'),
            [BOARD]: board()
        })

        assert.deepEqual(
            select(documents, OLD, 'BEFORE'),
            { [OLD]: 'BEFORE' },
            reason
        )
        assert.deepEqual(
            select(documents, BOARD, 'part0_NOW'),
            { [USED]: 'NOW', [BOARD]: 'part0_NOW' },
            reason
        )
        const unnamed = select(documents, BOARD, 'Net_R1_Pad2')
        assert.match(unnamed[USED], /^UnknownNet/u, reason)
        assert.equal(unnamed[OLD], undefined, reason)
    }
})

test('names still lead to a sheet that the design shows no more', async () => {
    const documents = await FakeNetDesign.open({
        [MAIN]: main('used.kicad_sch'),
        [USED]: pair(PLACE, 'NOW'),
        [OLD]: pair(GONE, 'SUPPLY'),
        [BOARD]: board()
    })
    const supply = { [OLD]: 'SUPPLY', [BOARD]: 'SUPPLY' }

    assert.deepEqual(select(documents, OLD, 'SUPPLY'), supply)
    assert.deepEqual(select(documents, BOARD, 'SUPPLY'), supply)
})

test('a sheet counts as long as nothing proves that it is not shown', async () => {
    const sheet = pair(PLACE, 'BEFORE')
    for (const [reason, files] of [
        ['the root sheet is not open', {}],
        [
            'a sheet on the way is not open',
            { [MAIN]: main('missing.kicad_sch') }
        ],
        ['the design shows it', { [MAIN]: main('old.kicad_sch') }],
        // Copies of a design keep all identifiers.
        [
            'the copy in another folder dropped it',
            {
                [MAIN]: main('old.kicad_sch'),
                'copy/main.kicad_sch': main('used.kicad_sch'),
                'copy/used.kicad_sch': pair(PLACE, 'BEFORE')
            }
        ]
    ]) {
        const documents = await FakeNetDesign.open({
            ...files,
            [OLD]: sheet,
            [BOARD]: board()
        })

        assert.equal(
            select(documents, OLD, 'BEFORE')[BOARD],
            'part0_NOW',
            reason
        )
        assert.equal(
            select(documents, BOARD, 'part0_NOW')[OLD],
            'BEFORE',
            reason
        )
    }
})

test('a sheet that the design shows no more does not lead into the others', async () => {
    const entries = { 1: 'IN' }
    const used = FakeNetDesign.sheet(parts([['R1', PLACE]], [['R2', PLACE]]), [
        { pin: '1', parts: [0, 1], port: 'IN' }
    ])
    const old = FakeNetDesign.sheet(
        parts([['R3', GONE]]),
        [{ pin: '1', parts: [0, 1], name: 'BEFORE' }],
        [{ place: 1, name: 'below', file: 'used.kicad_sch', entries }]
    )
    const root = FakeNetDesign.withId(
        FakeNetDesign.sheet(
            parts([['J1', '/' + ROOT_ID]]),
            [{ pin: '1', parts: [0, 1], name: 'NOW' }],
            [{ place: 1, name: 'part0', file: 'used.kicad_sch', entries }]
        ),
        ROOT_ID
    )
    const documents = await FakeNetDesign.open({
        [MAIN]: root,
        [USED]: used,
        [OLD]: old
    })
    const group = { [MAIN]: 'NOW', [USED]: 'IN' }

    assert.deepEqual(select(documents, MAIN, 'NOW'), group)
    // The way up is clear, since only one sheet shows this one.
    assert.deepEqual(select(documents, USED, 'IN'), group)
    assert.deepEqual(select(documents, OLD, 'BEFORE'), { [OLD]: 'BEFORE' })
})

test('only the places that are left count on a sheet that is shown several times', async () => {
    const second = `/${ROOT_ID}/${FakeNetDesign.symbolId(1)}`
    const documents = await FakeNetDesign.open({
        [MAIN]: main('used.kicad_sch', 'used.kicad_sch'),
        [USED]: FakeNetDesign.sheet(
            parts(
                [
                    ['R1', PLACE],
                    ['R3', second],
                    ['R5', GONE]
                ],
                [
                    ['R2', PLACE],
                    ['R4', second],
                    ['R6', GONE]
                ]
            ),
            [{ pin: '1', parts: [0, 1], name: 'IN' }]
        ),
        [BOARD]: FakeNetDesign.board(
            parts(...[1, 2, 3, 4, 5, 6].map((number) => [['R' + number]])),
            {
                '/part0/IN': ['R1.1', 'R2.1'],
                '/part1/IN': ['R3.1', 'R4.1'],
                REUSED: ['R5.1', 'R6.1']
            }
        )
    })

    assert.equal(select(documents, BOARD, 'part0_IN')[USED], 'IN')
    assert.equal(select(documents, BOARD, 'part1_IN')[USED], 'IN')
    assert.equal(select(documents, BOARD, 'REUSED')[USED], undefined)
})
