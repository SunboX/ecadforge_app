import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbInteractionPrimitiveModel } from 'circuitjson-toolkit/extensions'
import { EcadPcbPrimitives } from '../../src/core/ecad/EcadPcbPrimitives.mjs'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeSharedReferenceBoards } from '../helpers/FakeSharedReferenceBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const openBoard = async () => {
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/board.kicad_pcb': FakeViewerPage.BOARD
    })
    return documentModel
}

test('EcadPcbPrimitives prepares the elements of a board once', async () => {
    const documentModel = await openBoard()

    const first = EcadPcbPrimitives.resolve(documentModel)
    const second = EcadPcbPrimitives.resolve(documentModel)

    assert.ok(first.primitives.length >= 10)
    assert.equal(first.primitives, second.primitives)
    assert.equal(first.anchors, second.anchors)
    // Sharing the preparation changes nothing in the result.
    assert.deepEqual(first, PcbInteractionPrimitiveModel.build(documentModel))
})

test('EcadPcbPrimitives lists the same nets without the reports', async () => {
    for (const documentModel of [
        await openBoard(),
        FakeSharedReferenceBoards.circuitJson(),
        FakeSharedReferenceBoards.altium()
    ]) {
        assert.deepEqual(
            EcadPcbPrimitives.resolveNets(documentModel).map(
                ({ name }) => name
            ),
            EcadPcbPrimitives.resolve(documentModel).nets.map(
                ({ name }) => name
            )
        )
    }
})

test('NetSelectionModel finds nets of frozen and changing documents', async () => {
    const documentModel = await openBoard()

    for (const _pass of [1, 2]) {
        assert.equal(
            NetSelectionModel.resolveDocumentNetKey(documentModel, '/gnd'),
            'GND'
        )
        assert.equal(
            NetSelectionModel.documentHasNetKey(documentModel, 'VCC'),
            false
        )
        assert.deepEqual(
            NetSelectionModel.resolveDocumentNetNames(documentModel).sort(),
            NetSelectionModel.resolveDocumentNetNames(
                structuredClone(documentModel)
            ).sort()
        )
    }

    // The caller may do with the list what it wants.
    NetSelectionModel.resolveDocumentNetNames(documentModel).length = 0
    assert.ok(
        NetSelectionModel.resolveDocumentNetNames(documentModel).length >= 3
    )

    const changing = { nets: [{ name: 'FIRST' }] }
    assert.equal(NetSelectionModel.documentHasNetKey(changing, 'SECOND'), false)
    changing.nets.push({ name: 'SECOND' })
    assert.equal(NetSelectionModel.documentHasNetKey(changing, 'SECOND'), true)
})
