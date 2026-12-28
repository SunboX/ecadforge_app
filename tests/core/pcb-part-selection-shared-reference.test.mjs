import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { AppControllerDeepLinkState } from '../../src/AppControllerDeepLinkState.mjs'
import { AppControllerDocumentSelection } from '../../src/AppControllerDocumentSelection.mjs'
import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbComponentSelectionModel } from '../../src/core/PcbComponentSelectionModel.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeSharedReferenceBoards } from '../helpers/FakeSharedReferenceBoards.mjs'

const { PLACES, SHARED } = FakeSharedReferenceBoards

/**
 * Opens the fake board in every form the app draws.
 * @returns {Promise<{ form: string, documentModel: object, scale: number, padX: number }[]>}
 */
async function openBoards() {
    const [kicad] = await FakeSharedReferenceBoards.kicad()
    return [
        {
            form: 'kicad',
            documentModel: kicad.documentModel,
            scale: 1,
            padX: 1
        },
        {
            form: 'altium',
            documentModel: FakeSharedReferenceBoards.altium(),
            scale: 10,
            padX: 0
        },
        {
            form: 'circuitjson',
            documentModel: Parser.parse({
                fileName: 'shared.json',
                data: JSON.stringify(FakeSharedReferenceBoards.circuitJson())
            }),
            scale: 1,
            padX: 0
        }
    ]
}

/**
 * Lists the keys of all parts of a document.
 * @param {object} documentModel Document model.
 * @returns {string[]}
 */
function keysOf(documentModel) {
    return EcadDocumentComponents.resolve(documentModel).map((row, index) =>
        PcbComponentSelectionModel.resolveComponentKey(row, index)
    )
}

/**
 * Builds the state of the app with open documents.
 * @param {{ id: string, documentModel: object }[]} documents Open documents.
 * @returns {AppState}
 */
function stateOf(documents) {
    return new AppState({ documents, activeDocumentId: documents[0].id })
}

test('every part has a key of its own, a reference used once stays the key', async () => {
    for (const { form, documentModel } of await openBoards()) {
        const keys = keysOf(documentModel)

        assert.equal(new Set(keys).size, PLACES.length, form)
        assert.deepEqual(keys.slice(3), ['R1', 'R10'], form)
        assert.deepEqual(
            keys.map((key) =>
                PcbComponentSelectionModel.resolveReference(documentModel, key)
            ),
            PLACES.map(({ reference }) => reference),
            form
        )
        assert.deepEqual(
            keys.map((key) =>
                PcbComponentSelectionModel.resolveSelectedComponentSide(
                    documentModel,
                    key
                )
            ),
            PLACES.map(({ isBottom }) => (isBottom ? 'bottom' : 'top')),
            form
        )
    }
})

test('a click on the board hits the part below it', async () => {
    for (const { form, documentModel, scale, padX } of await openBoards()) {
        const keys = keysOf(documentModel)

        PLACES.forEach((place, index) => {
            const hits = EcadRendererService.hitTestPcb(
                documentModel,
                { x: place.x * scale + padX, y: place.y * scale },
                { side: place.isBottom ? 'bottom' : 'top', tolerance: 0.1 }
            ).filter((hit) => hit.componentKey)

            assert.ok(hits.length, form)
            for (const hit of hits) {
                assert.equal(hit.componentKey, keys[index], form)
                assert.equal(
                    hit.componentReference || hit.componentKey,
                    place.reference,
                    form
                )
            }
        })
    }
})

test('a reference that lies on another part does not take its click', async () => {
    // The reference of the second part is drawn 3 mm above it.
    const [{ documentModel }] = await FakePartDocuments.open({
        'made/near.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({ reference: 'C5', x: 60, y: 57 }),
            FakePartDocuments.footprint({ reference: 'R1', x: 60, y: 60 })
        ])
    })
    const hits = EcadRendererService.hitTestPcb(
        documentModel,
        { x: 60, y: 57 },
        { side: 'top', tolerance: 0.1 }
    )

    assert.ok(hits.some((hit) => hit.type === 'text'))
    assert.equal(hits.find((hit) => hit.componentKey)?.componentKey, 'C5')
})

test('a solid with an offset origin keeps its owning row across a worker handoff', async () => {
    const native = FakeSharedReferenceBoards.altium()
    const [first, second] = native.pcb.components
    // Its origin is on the other part of the same name and side.
    native.pcb.componentBodies = [
        {
            componentIndex: second.componentIndex,
            projectionSide: 'top',
            positionMil: { x: first.x, y: first.y },
            staticGeometry: {
                status: 'complete',
                kind: 'cylinder',
                radiusMil: 10,
                heightMil: 20,
                standoffHeightMil: 0
            }
        }
    ]
    const document = {
        schema: 'ecad-toolkit.document.v1',
        source: { format: 'altium' },
        extensions: { altium: { native } },
        model: FakeSharedReferenceBoards.circuitJson()
    }
    const keys = keysOf(document)
    assert.equal(keys[1], 'part_1')
    const message = structuredClone(EcadScene3dService.workerDocument(document))
    for (const scene of [
        EcadScene3dService.build(document),
        await EcadScene3dService.prepare(message)
    ]) {
        const [solid] = scene.staticBodyPlacements
        assert.equal(solid.designator, SHARED)
        assert.equal(solid.componentKey, keys[1])
        assert.equal(solid.selectionKey, keys[1])
        assert.equal(scene.components[1].componentKey, keys[1])
    }
})

test('the 3D scene knows its parts by the same keys', async () => {
    for (const { form, documentModel } of await openBoards()) {
        const scene = await EcadScene3dService.prepare(documentModel)

        assert.deepEqual(
            scene.components.map(
                ({ componentKey, designator }) => componentKey || designator
            ),
            keysOf(documentModel),
            form
        )
        assert.deepEqual(
            scene.components.map(({ designator }) => designator),
            PLACES.map(({ reference }) => reference),
            form
        )
    }
})

test('links with a reference select the first part, links with an id that part', async () => {
    const documents = await FakeSharedReferenceBoards.kicad()
    const { documentModel, id } = documents[0]
    const rows = EcadDocumentComponents.resolve(documentModel)
    const keys = keysOf(documentModel)
    const restored = (component) => {
        const state = stateOf(documents)
        AppControllerDeepLinkState.restoreComponent(state, component)
        return state.getSnapshot().selectedPcbComponents[id]
    }

    assert.equal(restored(SHARED), keys[0])
    assert.equal(restored(keys[1]), keys[1])
    assert.equal(restored('R1'), 'R1')
    assert.equal(restored(rows[3].pcbComponentId), 'R1')
    assert.equal(restored('UNKNOWN'), 'UNKNOWN')
})

test('a second click clears one part, a click on its twin moves on', async () => {
    const documents = await FakeSharedReferenceBoards.kicad()
    const { documentModel, id } = documents[0]
    const keys = keysOf(documentModel)
    const state = stateOf(documents)
    const click = (componentKey) => {
        AppControllerPcbStateHandlers.handleComponentSelection(state, {
            documentId: id,
            componentKey
        })
        return state.getSnapshot().selectedPcbComponents[id]
    }

    assert.equal(click(keys[0]), keys[0])
    assert.equal(click(keys[1]), keys[1])
    // The reference alone means the part that is already selected.
    assert.equal(click(SHARED), undefined)
    assert.equal(click(SHARED), keys[0])
})

test('a symbol and each of its footprints select each other', async () => {
    const documents = await FakeSharedReferenceBoards.kicad({
        sheet: [SHARED, 'R1']
    })
    const board = documents.find(
        ({ documentModel }) => documentModel.source.fileType === 'kicad_pcb'
    )
    const sheet = documents.find((entry) => entry !== board)
    const keys = keysOf(board.documentModel)
    const select = (selection, target, key, clearKey) =>
        PcbComponentSelectionModel.withSessionSelection(
            selection,
            documents,
            target.id,
            key,
            clearKey
        )

    const second = select({}, board, keys[1])
    assert.deepEqual(second, { [board.id]: keys[1], [sheet.id]: SHARED })
    // The symbol keeps the footprint that is selected already.
    assert.deepEqual(select(second, sheet, SHARED), second)
    assert.deepEqual(select({}, sheet, SHARED), {
        [board.id]: keys[0],
        [sheet.id]: SHARED
    })
    assert.deepEqual(select(second, sheet, '', SHARED), {})
    assert.deepEqual(select(second, board, '', keys[1]), {})
    assert.equal(
        AppControllerDocumentSelection.buildCompatibleViewPatch('schematic', {
            activeDocumentId: board.id,
            activeView: 'pcb',
            documents,
            selectedPcbComponents: { [board.id]: keys[1] }
        }).activeDocumentId,
        sheet.id
    )
})

test('boards whose references do not tell their parts apart stay unlinked', async () => {
    const [first] = await FakeSharedReferenceBoards.kicad()
    const [second] = await FakePartDocuments.open({
        'made/other.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({ reference: SHARED }),
            FakePartDocuments.footprint({ reference: SHARED, x: 90 }),
            FakePartDocuments.footprint({ reference: 'R1', y: 90 })
        ])
    })
    const documents = [first, { ...second, id: 'other' }]
    const [key] = keysOf(first.documentModel)
    const [otherKey] = keysOf(second.documentModel)
    const select = (selection, componentKey, clearKey) =>
        PcbComponentSelectionModel.withSessionSelection(
            selection,
            documents,
            first.id,
            componentKey,
            clearKey
        )

    assert.deepEqual(select({}, key), { [first.id]: key })
    assert.deepEqual(select({}, 'R1'), { [first.id]: 'R1', other: 'R1' })
    assert.deepEqual(select({ [first.id]: key, other: otherKey }, '', key), {
        other: otherKey
    })
})
