import assert from 'node:assert/strict'
import test from 'node:test'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeAltiumSheets } from '../helpers/FakeAltiumSheets.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'

const TOP = 'made/top.SchDoc'
const LEFT = 'made/sheets/left.SchDoc'
const RIGHT = 'made/right.SchDoc'

/**
 * Writes a sheet whose ports each have a wire with nothing at its other end.
 * @param {string[]} names Names of the ports, which stand 40 units apart.
 * @returns {Uint8Array}
 */
const sheet = (names) =>
    FakeAltiumSheets.sheet({
        ports: names.map((name, index) => [name, 100, 300 - 40 * index]),
        wires: names.map((_, index) => [
            160,
            300 - 40 * index,
            260,
            300 - 40 * index
        ])
    })

/**
 * Writes the upper sheet. Wires without names join its two symbols.
 * @param {string} rightName Name of the right sheet.
 * @param {string[]} leftNames Entries of the left symbol from top to bottom.
 * @param {string[]} rightNames Entries of the right symbol from top to bottom.
 * @returns {Uint8Array}
 */
const top = (rightName, leftNames, rightNames) =>
    FakeAltiumSheets.sheet({
        symbols: [
            {
                x: 100,
                y: 300,
                name: 'Left',
                file: 'left.SchDoc',
                entries: leftNames.map((name, index) => [
                    name,
                    'right',
                    20 + 20 * index
                ])
            },
            {
                x: 300,
                y: 300,
                name: rightName,
                file: 'RIGHT.SchDoc',
                entries: rightNames.map((name, index) => [
                    name,
                    'left',
                    20 + 20 * index
                ])
            }
        ],
        wires: leftNames.map((_, index) => [
            180,
            280 - 20 * index,
            300,
            280 - 20 * index
        ])
    })

/**
 * Opens the three sheets and returns the names of the nets at their ports.
 * @param {string} rightName Name of the right sheet.
 * @returns {Promise<{ documents: { id: string, documentModel: object }[], netAt: (id: string, port: string) => string }>}
 */
const openDesign = async (rightName) => {
    const documents = await FakeNetDesign.open({
        [TOP]: top(rightName, ['\\READY', 'Reset'], ['Go', 'RESET']),
        // A bar above the name may span single letters or all of them.
        [LEFT]: sheet(['R\\E\\A\\D\\Y\\', 'Reset']),
        [RIGHT]: sheet(['Reset', 'GO'])
    })
    return {
        documents,
        netAt: (id, port) => {
            const { schematic } = documents.find((entry) => entry.id === id)
                .documentModel.extensions.altium.native
            return schematic.nets.find((net) =>
                net.ports.some(({ name }) => name === port)
            ).name
        }
    }
}

test('Altium sheet entries lead to the ports of other sheets', async () => {
    const { documents, netAt } = await openDesign('Right')
    const onTop = new Set()

    for (const [left, right] of [
        ['R\\E\\A\\D\\Y\\', 'GO'],
        ['Reset', 'Reset']
    ]) {
        const selected = NetSelectionModel.withSessionSelection(
            {},
            documents,
            LEFT,
            netAt(LEFT, left)
        )
        assert.equal(selected[RIGHT], netAt(RIGHT, right), left)
        assert.ok(selected[TOP], left)
        onTop.add(selected[TOP])
        for (const [id, key] of Object.entries(selected)) {
            assert.deepEqual(
                NetSelectionModel.withSessionSelection({}, documents, id, key),
                selected,
                `${id} ${key}`
            )
        }
    }
    assert.equal(onTop.size, 2)
})

test('a symbol that repeats a sheet joins the nets that all copies share', async () => {
    const { documents, netAt } = await openDesign('Repeat(Right,1,4)')
    const key = netAt(LEFT, 'R\\E\\A\\D\\Y\\')
    const selected = NetSelectionModel.withSessionSelection(
        {},
        documents,
        LEFT,
        key
    )

    assert.equal(selected[RIGHT], netAt(RIGHT, 'GO'))
    // All copies agree on the one net that this symbol shows.
    assert.deepEqual(
        NetSelectionModel.withSessionSelection(
            {},
            documents,
            RIGHT,
            selected[RIGHT]
        ),
        selected
    )
})
