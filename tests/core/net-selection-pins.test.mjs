import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'

const SHEET = 'made/main.kicad_sch'
const BOARD = 'made/main.kicad_pcb'
const PARTS = ['R1', 'R2', 'R3'].map((reference) => ({
    reference,
    value: '1k',
    pins: FakeDesign.numbers(4)
}))
/** Unnamed on the sheet, and the last one with another name than on the board. */
const WIRES = [
    { pin: '1', parts: [0, 1], name: 'GND' },
    { pin: '2', parts: [0, 1] },
    { pin: '3', parts: [1, 2] },
    { pin: '4', parts: [0, 2], name: 'OUT' }
]
const NETS = {
    GND: ['R1.1', 'R2.1'],
    'Net-(R2-Pad3)': ['R2.3', 'R3.3'],
    'Net-(R1-Pad2)': ['R1.2', 'R2.2'],
    LED: ['R1.4', 'R2.4', 'R3.4']
}
const PAIRS = [
    ['GND', 'GND'],
    ['UnknownNet1', 'Net_R1_Pad2'],
    ['UnknownNet2', 'Net_R2_Pad3'],
    ['OUT', 'LED']
]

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
 * Opens the sheet and the board of one design.
 * @param {object} [options] What differs.
 * @param {object[]} [options.boardParts] Parts of the board.
 * @param {Record<string, string[]>} [options.nets] Nets of the board.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
const openDesign = ({ boardParts = PARTS, nets = NETS } = {}) =>
    FakeNetDesign.open({
        [SHEET]: FakeNetDesign.sheet(PARTS, WIRES),
        [BOARD]: FakeNetDesign.board(boardParts, nets)
    })

test('a net without a name is found by its pins, from the sheet and from the board', async () => {
    const documents = await openDesign()
    const namesOf = (id) =>
        NetSelectionModel.resolveDocumentNetNames(
            documents.find((entry) => entry.id === id).documentModel
        ).sort()
    assert.deepEqual(namesOf(SHEET), PAIRS.map(([key]) => key).sort())
    assert.deepEqual(namesOf(BOARD), PAIRS.map(([, key]) => key).sort())

    for (const [onSheet, onBoard] of PAIRS) {
        const both = { [SHEET]: onSheet, [BOARD]: onBoard }
        assert.deepEqual(select(documents, SHEET, onSheet), both, onSheet)
        assert.deepEqual(select(documents, BOARD, onBoard), both, onBoard)
    }
})

test('deselecting a net without a name clears it in both documents', async () => {
    const documents = await openDesign()

    for (const [onSheet, onBoard] of PAIRS) {
        for (const [id, key] of [
            [SHEET, onSheet],
            [BOARD, onBoard]
        ]) {
            assert.deepEqual(
                NetSelectionModel.withSessionSelection(
                    select(documents, id, key),
                    documents,
                    id,
                    '',
                    key
                ),
                {},
                `${id} ${key}`
            )
        }
    }
})

test('pins that lead to several nets alike choose none of them', async () => {
    const documents = await openDesign({
        nets: { A: ['R1.2'], B: ['R2.2'], C: ['R1.4', 'R3.4'], D: ['R2.4'] }
    })

    assert.deepEqual(select(documents, SHEET, 'UnknownNet1'), {
        [SHEET]: 'UnknownNet1'
    })
    // Two pins against one: the board splits a net that the sheet joins.
    assert.equal(select(documents, SHEET, 'OUT')[BOARD], 'C')
})

test('a net that has its namesake is not taken for another one', async () => {
    const documents = await openDesign({
        // The board connects the unnamed net of the sheet with its ground.
        nets: { GND: ['R1.1', 'R2.1', 'R1.2', 'R2.2'] }
    })

    assert.deepEqual(select(documents, SHEET, 'UnknownNet1'), {
        [SHEET]: 'UnknownNet1'
    })
    assert.deepEqual(select(documents, BOARD, 'GND'), {
        [SHEET]: 'GND',
        [BOARD]: 'GND'
    })
})

test('unnamed nets of two sheets stay apart', async () => {
    const other = 'made/other.kicad_sch'
    const documents = await FakeNetDesign.open({
        [SHEET]: FakeNetDesign.sheet(PARTS, WIRES),
        [other]: FakeNetDesign.sheet(
            PARTS.map(({ reference, ...part }) => ({
                reference: reference.replace('R', 'C'),
                ...part
            })),
            WIRES
        )
    })

    assert.deepEqual(select(documents, SHEET, 'UnknownNet1'), {
        [SHEET]: 'UnknownNet1'
    })
    assert.equal(select(documents, SHEET, 'GND')[other], 'GND')
})

test('later documents of a project take over the selected net', async () => {
    const documents = await openDesign()
    const snapshot = {
        activeDocumentId: SHEET,
        documents: documents.filter(({ id }) => id === SHEET),
        selectedNets: { [SHEET]: 'UnknownNet1' },
        selectedPcbComponents: {}
    }
    const patch = (state, openedWith) =>
        AppControllerPcbStateHandlers.selectionsWithLaterDocuments(
            state,
            documents,
            openedWith
        )

    assert.deepEqual(patch(snapshot, SHEET), {
        selectedNets: { [SHEET]: 'UnknownNet1', [BOARD]: 'Net_R1_Pad2' }
    })
    assert.deepEqual(patch(snapshot, undefined), {})
    assert.deepEqual(patch({ ...snapshot, selectedNets: {} }, SHEET), {})
})
