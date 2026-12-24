import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { SelectedPartBoard } from '../../src/core/SelectedPartBoard.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const THICKNESS = 2.4

/** Height of the made-up 3D model above the side of its part. */
const HEIGHT = 0.5

/**
 * Lists the rows of a made-up part with a 3D model above its side.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {object[]}
 */
function partRows(side) {
    const place = { x: 3, y: 4 }
    const height = THICKNESS / 2 + HEIGHT
    return [
        {
            type: 'source_component',
            source_component_id: 'source_u1',
            name: 'U1',
            ftype: 'simple_chip',
            footprint: 'LAND'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_u1',
            source_component_id: 'source_u1',
            center: place,
            width: 5,
            height: 3,
            rotation: 0,
            layer: side
        },
        {
            type: 'pcb_smtpad',
            pcb_smtpad_id: 'pad_1',
            pcb_component_id: 'pcb_u1',
            shape: 'rect',
            ...place,
            width: 1,
            height: 1,
            layer: side,
            port_hints: ['1']
        },
        {
            type: 'cad_component',
            cad_component_id: 'cad_u1',
            pcb_component_id: 'pcb_u1',
            source_component_id: 'source_u1',
            position: { ...place, z: side === 'top' ? height : -height },
            rotation: { x: 0, y: 0, z: 0 },
            model_step_url: '${KICAD9_3DMODEL_DIR}/Made.3dshapes/LAND.step'
        }
    ]
}

/**
 * Builds the row of a made-up board.
 * @param {object} [facts] Further fields.
 * @returns {object}
 */
function boardRow(facts) {
    return {
        type: 'pcb_board',
        pcb_board_id: 'board',
        center: { x: 0, y: 0 },
        width: 40,
        height: 40,
        ...facts
    }
}

/**
 * Opens rows as a CircuitJSON file.
 * @param {object[]} rows Rows.
 * @returns {Promise<object[]>}
 */
function open(rows) {
    return FakePartDocuments.open({ 'made/board.json': JSON.stringify(rows) })
}

/**
 * Finds the footprint in the rows of an opened document.
 * @param {{ documentModel: object }[]} documents Opened documents.
 * @returns {object}
 */
function componentOf([{ documentModel }]) {
    return documentModel.model.find((row) => row.type === 'pcb_component')
}

for (const side of ['top', 'bottom']) {
    test(`the 3D model of an exported part keeps its height: ${side}`, async () => {
        const documents = await open([
            boardRow({ thickness: THICKNESS, num_layers: 4 }),
            ...partRows(side)
        ])

        for (const shown of [
            documents,
            await FakePartDocuments.alone(documents)
        ]) {
            const result = await FakePartDocuments.export('kicad', shown)
            const { child } = SExpressionTree
            const model = child(result.tree('kicad/LAND.kicad_mod'), 'model')

            assert.equal(child(child(model, 'offset'), 'xyz')[3], HEIGHT)
        }
    })
}

test('an exported part states its board also after further exports', async () => {
    const facts = {
        num_layers: 5,
        thickness: THICKNESS,
        altium_copper_layer_ids: [1, 2, 39, 3, 32]
    }
    const documents = await open([boardRow(facts), ...partRows('top')])
    const once = await FakePartDocuments.alone(documents)
    const twice = await FakePartDocuments.alone(once)

    for (const shown of [once, twice]) {
        assert.deepEqual(componentOf(shown).source_board, facts)
        assert.ok(
            shown[0].documentModel.model.every(
                (row) => row.type !== 'pcb_board'
            )
        )
    }
})

test('a part of a board that tells nothing states no board', async () => {
    const documents = await open([boardRow(), ...partRows('top')])
    const alone = await FakePartDocuments.alone(documents)

    assert.equal('source_board' in componentOf(alone), false)
})

test('the board of a document counts more than the one a part states', () => {
    const component = {
        type: 'pcb_component',
        source_board: { num_layers: 12, thickness: 1 }
    }

    assert.deepEqual(
        SelectedPartBoard.of(
            [boardRow({ num_layers: 4 }), component],
            component
        ),
        { num_layers: 4 }
    )
    assert.deepEqual(
        SelectedPartBoard.of([component], component),
        component.source_board
    )
    assert.deepEqual(SelectedPartBoard.of([]), {})
})
