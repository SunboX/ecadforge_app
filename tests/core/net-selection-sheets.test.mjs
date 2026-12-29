import assert from 'node:assert/strict'
import test from 'node:test'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'

const MAIN = 'made/main.kicad_sch'
const LEFT = 'made/left.kicad_sch'
const RIGHT = 'made/right.kicad_sch'
const BOARD = 'made/main.kicad_pcb'

/**
 * Describes parts with four pins.
 * @param {...string} references References of the parts.
 * @returns {import('../helpers/FakeDesign.mjs').FakePart[]}
 */
const parts = (...references) =>
    references.map((reference) => ({
        reference,
        value: '1k',
        pins: FakeDesign.numbers(4)
    }))

/**
 * Selects a net in one of the open documents.
 * @param {{ id: string, documentModel: object }[]} documents Documents.
 * @param {string} id Document.
 * @param {string} key Net.
 * @returns {{ [documentId: string]: string }} Selected nets.
 */
const select = (documents, id, key) =>
    NetSelectionModel.withSessionSelection({}, documents, id, key)

/**
 * Checks that every net of a group selects the whole group, and that a second
 * click clears it.
 * @param {{ id: string, documentModel: object }[]} documents Documents.
 * @param {{ [documentId: string]: string }} group One net in each document.
 * @returns {void}
 */
const assertGroup = (documents, group) => {
    for (const [id, key] of Object.entries(group)) {
        assert.deepEqual(select(documents, id, key), group, `${id} ${key}`)
        assert.deepEqual(
            NetSelectionModel.withSessionSelection(
                group,
                documents,
                id,
                '',
                key
            ),
            {},
            `clears ${id} ${key}`
        )
    }
}

/**
 * Two sheets call their nets RED and BLUE, but the sheet above crosses them.
 * Another net joins both sheets without any name or pin on the way.
 */
const CROSSED = {
    [MAIN]: FakeNetDesign.sheet(
        [],
        [
            { pin: '1', parts: [0, 1], name: 'WARM' },
            { pin: '2', parts: [0, 1] },
            { pin: '3', parts: [0, 1] }
        ],
        [
            {
                place: 0,
                name: 'left',
                file: 'left.kicad_sch',
                entries: { 1: 'RED', 2: 'BLUE', 3: 'CLOCK' }
            },
            {
                place: 1,
                name: 'right',
                file: 'right.kicad_sch',
                entries: { 1: 'BLUE', 2: 'RED', 3: 'TICK' }
            }
        ]
    ),
    [LEFT]: FakeNetDesign.sheet(parts('R1', 'R2'), [
        { pin: '1', parts: [0, 1], port: 'RED' },
        { pin: '2', parts: [0, 1], port: 'BLUE' },
        { pin: '3', parts: [0, 1], port: 'CLOCK' }
    ]),
    [RIGHT]: FakeNetDesign.sheet(parts('R3', 'R4'), [
        { pin: '1', parts: [0, 1], port: 'RED' },
        { pin: '2', parts: [0, 1], port: 'BLUE' },
        { pin: '3', parts: [0, 1], port: 'TICK' }
    ])
}
const CROSSED_BOARD = FakeNetDesign.board(parts('R1', 'R2', 'R3', 'R4'), {
    '/WARM': ['R1.1', 'R2.1', 'R3.2', 'R4.2'],
    'Net-(R1-Pad2)': ['R1.2', 'R2.2', 'R3.1', 'R4.1'],
    'Net-(R1-Pad3)': ['R1.3', 'R2.3', 'R3.3', 'R4.3']
})
const CROSSED_GROUPS = [
    { [MAIN]: 'WARM', [LEFT]: 'RED', [RIGHT]: 'BLUE', [BOARD]: 'WARM' },
    {
        [MAIN]: 'UnknownNet1',
        [LEFT]: 'BLUE',
        [RIGHT]: 'RED',
        [BOARD]: 'Net_R1_Pad2'
    },
    {
        [MAIN]: 'UnknownNet2',
        [LEFT]: 'CLOCK',
        [RIGHT]: 'TICK',
        [BOARD]: 'Net_R1_Pad3'
    }
]

/**
 * Leaves documents out of a group.
 * @param {{ [documentId: string]: string }} group One net in each document.
 * @param {...string} ids Documents to leave out.
 * @returns {{ [documentId: string]: string }}
 */
const without = (group, ...ids) =>
    Object.fromEntries(
        Object.entries(group).filter(([id]) => !ids.includes(id))
    )

test('sheet symbols and the board join the nets of all sheets, whatever they are called', async () => {
    const documents = await FakeNetDesign.open({
        ...CROSSED,
        [BOARD]: CROSSED_BOARD
    })

    assert.equal(documents.length, 4)
    for (const group of CROSSED_GROUPS) assertGroup(documents, group)
})

test('the sheets of a design need no board to join their nets', async () => {
    const documents = await FakeNetDesign.open(CROSSED)

    for (const group of CROSSED_GROUPS) {
        assertGroup(documents, without(group, BOARD))
    }
})

test('the board tells the nets of two sheets apart where the sheet above them is missing', async () => {
    const documents = await FakeNetDesign.open({
        [LEFT]: CROSSED[LEFT],
        [RIGHT]: CROSSED[RIGHT],
        [BOARD]: CROSSED_BOARD
    })

    for (const group of CROSSED_GROUPS) {
        assertGroup(documents, without(group, MAIN))
    }
})

test('files of another opening belong to no sheet symbol', async () => {
    const documents = (await FakeNetDesign.open(CROSSED)).map(
        (entry, opening) => ({ ...entry, opening })
    )

    // Nothing but the names is left to go by.
    assert.deepEqual(select(documents, LEFT, 'RED'), {
        [LEFT]: 'RED',
        [RIGHT]: 'RED'
    })
    assert.deepEqual(select(documents, LEFT, 'CLOCK'), { [LEFT]: 'CLOCK' })
})

test('a sheet may give a net the name of another net on the board', async () => {
    const inner = 'made/inner.kicad_sch'
    const documents = await FakeNetDesign.open({
        [MAIN]: FakeNetDesign.sheet(parts('R1', 'R2'), [
            { pin: '1', parts: [0, 1], name: 'CC' }
        ]),
        [inner]: FakeNetDesign.sheet(parts('R3'), [
            { pin: '1', parts: [0, 1], name: 'CC' }
        ]),
        [BOARD]: FakeNetDesign.board(parts('R1', 'R2', 'R3'), {
            '/CC': ['R1.1', 'R2.1'],
            '/inner/CC': ['R3.1']
        })
    })

    assertGroup(documents, { [MAIN]: 'CC', [BOARD]: 'CC' })
    assertGroup(documents, { [inner]: 'CC', [BOARD]: 'inner_CC' })
})

test('one moved pin does not outweigh a name that is the same in both files', async () => {
    const files = (count) => ({
        [MAIN]: FakeNetDesign.sheet(parts('R1', 'R2'), [
            { pin: '1', parts: [0, count - 1], name: 'CC' },
            { pin: '2', parts: [0, 1], name: 'DD' }
        ]),
        [BOARD]: FakeNetDesign.board(parts('R1', 'R2'), {
            CC: ['R1.3', 'R2.3'],
            EE: ['R1.1', 'R2.1'],
            DD: ['R1.2', 'R2.2']
        })
    })
    const [one, two] = await Promise.all(
        [1.4, 2].map((count) => FakeNetDesign.open(files(count)))
    )

    assertGroup(one, { [MAIN]: 'CC', [BOARD]: 'CC' })
    assertGroup(two, { [MAIN]: 'CC', [BOARD]: 'EE' })
    assertGroup(two, { [MAIN]: 'DD', [BOARD]: 'DD' })
})

test('a sheet used twice shows the nets of both uses, but speaks for the first only', async () => {
    const channel = 'made/channel.kicad_sch'
    const use = (place, name) => ({
        place,
        name,
        file: 'channel.kicad_sch',
        entries: { 1: 'IN', 2: 'SUPPLY' }
    })
    const documents = await FakeNetDesign.open({
        [MAIN]: FakeNetDesign.sheet(
            parts('J1'),
            [
                { pin: '1', parts: [0, 1], name: 'FIRST' },
                { pin: '1', parts: [2, 2.5] },
                { pin: '2', parts: [0, 2] }
            ],
            [use(1, 'one'), use(2, 'two')]
        ),
        [channel]: FakeNetDesign.sheet(parts('R1', 'R2'), [
            { pin: '1', parts: [0, 1], port: 'IN' },
            { pin: '2', parts: [0, 1], port: 'SUPPLY' }
        ]),
        [BOARD]: FakeNetDesign.board(parts('J1', 'R1', 'R2', 'R3', 'R4'), {
            '/FIRST': ['J1.1', 'R1.1', 'R2.1'],
            '/two/IN': ['R3.1', 'R4.1'],
            'Net-(J1-Pad2)': ['J1.2', 'R1.2', 'R2.2', 'R3.2', 'R4.2']
        })
    })

    assertGroup(documents, {
        [MAIN]: 'FIRST',
        [channel]: 'IN',
        [BOARD]: 'FIRST'
    })
    // Both uses share this net.
    const shared = select(documents, channel, 'SUPPLY')
    assert.equal(shared[BOARD], 'Net_J1_Pad2')
    assert.ok(shared[MAIN])
    // The parts on the sheet are those of the first use.
    const second = NetSelectionModel.resolveDocumentNetNames(
        documents.find(({ id }) => id === MAIN).documentModel
    ).find((key) => key !== 'FIRST' && key !== shared[MAIN])
    assert.deepEqual(select(documents, MAIN, second), {
        [MAIN]: second,
        [channel]: 'IN'
    })
})

test('sheets that contain each other come to an end', async () => {
    const loop = (file) =>
        FakeNetDesign.sheet(
            parts('R1'),
            [{ pin: '1', parts: [0, 1], port: 'LOOP' }],
            [{ place: 1, name: 'loop', file, entries: { 1: 'LOOP' } }]
        )
    const documents = await FakeNetDesign.open({
        [LEFT]: loop('right.kicad_sch'),
        [RIGHT]: loop('left.kicad_sch')
    })

    assertGroup(documents, { [LEFT]: 'LOOP', [RIGHT]: 'LOOP' })
})
