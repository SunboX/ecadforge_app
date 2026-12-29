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

test('a board finds the nets of every use on a sheet that is shown several times', async () => {
    const channel = 'made/channel.kicad_sch'
    const [first, second] = parts('R1', 'R2')
    const documents = await FakeNetDesign.open({
        [channel]: FakeNetDesign.sheet(
            [
                {
                    ...first,
                    uses: [
                        ['made', 'R1'],
                        ['made', 'R3'],
                        ['other', 'R5']
                    ]
                },
                {
                    ...second,
                    uses: [
                        ['made', 'R2'],
                        ['made', 'R4'],
                        ['other', 'R6']
                    ]
                }
            ],
            [
                { pin: '1', parts: [0, 1], name: 'IN' },
                { pin: '2', parts: [0, 1] },
                { pin: '3', parts: [0, 1] }
            ]
        ),
        [BOARD]: FakeNetDesign.board(
            parts('R1', 'R2', 'R3', 'R4', 'R5', 'R6'),
            {
                '/one/IN': ['R1.1', 'R2.1'],
                '/two/IN': ['R3.1', 'R4.1'],
                'Net-(R1-Pad2)': ['R1.2', 'R2.2'],
                'Net-(R3-Pad2)': ['R3.2', 'R4.2'],
                // Joins two nets of the sheet, which the first use tells apart.
                MIXED: ['R1.3', 'R2.3', 'R3.2'],
                'Net-(R5-Pad1)': ['R5.1', 'R6.1']
            }
        )
    })
    const unnamed = select(documents, BOARD, 'Net_R1_Pad2')[channel]
    const other = select(documents, BOARD, 'MIXED')[channel]

    assert.match(unnamed, /^UnknownNet/u)
    assert.match(other, /^UnknownNet/u)
    assert.notEqual(unnamed, other)
    for (const [key, onSheet] of [
        ['one_IN', 'IN'],
        ['two_IN', 'IN'],
        ['Net_R1_Pad2', unnamed],
        ['Net_R3_Pad2', unnamed],
        // Another project uses the sheet as well.
        ['Net_R5_Pad1', undefined]
    ]) {
        assert.equal(select(documents, BOARD, key)[channel], onSheet, key)
    }
    // The sheet itself names the parts of the first use.
    assert.equal(select(documents, channel, 'IN')[BOARD], 'one_IN')
    assert.equal(select(documents, channel, unnamed)[BOARD], 'Net_R1_Pad2')
    assert.deepEqual(
        NetSelectionModel.withSessionSelection(
            select(documents, BOARD, 'two_IN'),
            documents,
            BOARD,
            '',
            'two_IN'
        ),
        {}
    )
})

test('nets of the further uses of a sheet are found beside those of the first use', async () => {
    const channel = 'made/channel.kicad_sch'
    const documents = await FakeNetDesign.open({
        [channel]: FakeNetDesign.sheet(
            [
                {
                    ...parts('R1')[0],
                    uses: [
                        ['made', 'R1'],
                        ['made', 'R2']
                    ]
                }
            ],
            [
                { pin: '1', parts: [0, 1], name: 'OUT0' },
                { pin: '2', parts: [0, 1], name: 'SHIFT_IN' },
                { pin: '3', parts: [0, 1], name: 'SHIFT_OUT' }
            ]
        ),
        [BOARD]: FakeNetDesign.board(parts('R1', 'R2'), {
            // The name on the sheet is also that of the first use.
            '/OUT0': ['R1.1'],
            '/OUT4': ['R2.1'],
            // Both ends of the second use hang together.
            '/one/SHIFT_IN': ['R1.2'],
            '/one/SHIFT_OUT': ['R1.3'],
            '/two/SHIFT_OUT': ['R2.2', 'R2.3']
        })
    })

    for (const [key, onSheet] of [
        ['OUT0', 'OUT0'],
        ['OUT4', 'OUT0'],
        ['one_SHIFT_IN', 'SHIFT_IN'],
        ['one_SHIFT_OUT', 'SHIFT_OUT'],
        ['two_SHIFT_OUT', 'SHIFT_OUT']
    ]) {
        assert.equal(select(documents, BOARD, key)[channel], onSheet, key)
    }
    assert.equal(select(documents, channel, 'OUT0')[BOARD], 'OUT0')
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
