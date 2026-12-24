import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadPcbNetIdentity } from '../../src/core/ecad/EcadPcbNetIdentity.mjs'
import { FakeNetBoards } from '../helpers/FakeNetBoards.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const NAMES = ['+3V3', 'A_B', '/A_B', 'N$1', 'not listed']

const openBoard = async (path, content) => {
    const [{ documentModel }] = await FakePartDocuments.open({
        [path]: content
    })
    return documentModel
}

/** @returns {object} Native Altium board, whose nets keep their names. */
const altiumBoard = () => ({
    sourceFormat: 'altium',
    kind: 'pcb',
    pcb: { nets: NAMES.slice(0, 4).map((name) => ({ name })), tracks: [] }
})

/** @returns {object[]} CircuitJSON board of another program. */
const circuitJsonBoard = () =>
    NAMES.slice(0, 4).map((name, index) => ({
        type: 'source_net',
        source_net_id: `net_${index}`,
        name,
        member_source_group_ids: []
    }))

test('hits on a KiCad board state the name of the file and the key of the net', async () => {
    const board = await openBoard('made/board.kicad_pcb', FakeNetBoards.board())
    const hits = [
        { kind: 'track', netName: '/A_B' },
        { kind: 'track', netName: 'GND' },
        { kind: 'track', netName: 'not listed' },
        { kind: 'pad' }
    ]

    const named = EcadPcbNetIdentity.withNetKeys(board, hits)
    assert.deepEqual(named, [
        { kind: 'track', netName: '/A_B', netKey: 'A_B_2' },
        ...hits.slice(1)
    ])
    assert.deepEqual(named.map(EcadPcbNetIdentity.candidateKey), [
        'A_B_2',
        'GND',
        'not listed',
        ''
    ])
})

test('hits on rows get the name of the file, never the net with that name', async () => {
    const native = await openBoard(
        'made/board.kicad_pcb',
        FakeNetBoards.board()
    )
    const saved = await openBoard(
        'made/board.json',
        JSON.stringify(native.model)
    )
    // `X` is the key of the net `/X`, while the net `X` has the key `X_2`.
    const hits = [{ netName: 'X' }, { netName: 'X_2' }, { netName: 'GND' }]
    const named = [
        { netName: '/X', netKey: 'X' },
        { netName: 'X', netKey: 'X_2' },
        { netName: 'GND' }
    ]

    assert.deepEqual(EcadPcbNetIdentity.withRawNetNames(native, hits), named)
    assert.deepEqual(EcadPcbNetIdentity.withRawNetNames(saved, hits), named)
    // The drawing of a saved board is made from the rows as well.
    assert.deepEqual(EcadPcbNetIdentity.withNetKeys(saved, hits), named)
})

test('nets keep their names where the file has no others', async () => {
    const hits = NAMES.map((netName) => ({ kind: 'track', netName }))
    const gerber = await openBoard(
        'made/board.gtl',
        '%FSLAX46Y46*%\n%MOMM*%\n%TF.FileFunction,Copper,L1,Top*%\n' +
            '%ADD10R,2.0X1.5*%\nD10*\nX1000000Y1000000D03*\nM02*\n'
    )

    for (const board of [altiumBoard(), circuitJsonBoard(), gerber]) {
        const keyOf = EcadPcbNetIdentity.keysOfDrawing(board)
        assert.deepEqual(NAMES.map(keyOf), NAMES)
        for (const named of [
            EcadPcbNetIdentity.withNetKeys(board, hits),
            EcadPcbNetIdentity.withRawNetNames(board, hits)
        ]) {
            assert.ok(named.every((hit, index) => hit === hits[index]))
        }
    }
})
