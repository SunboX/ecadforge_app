import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadCircuitJsonContext } from '../../src/core/ecad/EcadCircuitJsonContext.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeSharedReferenceBoards } from '../helpers/FakeSharedReferenceBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Writes one layer of a Gerber archive.
 * @param {string[]} lines Drawing commands.
 * @returns {string}
 */
const layer = (...lines) =>
    ['%FSLAX24Y24*%', '%MOMM*%', '%ADD10C,0.500*%', 'D10*', ...lines, 'M02*']
        .map((line) => line + '\n')
        .join('')

const FILES = {
    Altium: {
        'made/board.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                ['U1', 'U2'].map((designator, index) => ({
                    designator,
                    footprint: 'BOX',
                    side: index ? 'bottom' : 'top',
                    pads: [
                        { name: '1', x: 300 + 900 * index, y: 400 },
                        { name: '2', x: 500 + 900 * index, y: 400 }
                    ]
                })),
                {
                    outline: [
                        { x: 0, y: 0 },
                        { x: 2000, y: 0 },
                        { x: 2000, y: 1000 },
                        { x: 0, y: 1000 }
                    ],
                    records: {
                        Tracks6: [
                            FakeNativePcbDrawings.track({ layer: 1 }, [
                                { x: 300, y: 400 },
                                { x: 1200, y: 700 }
                            ])
                        ]
                    }
                }
            )
        )
    },
    KiCad: { 'made/board.kicad_pcb': FakeViewerPage.BOARD },
    Gerber: {
        'made/board-F_Cu.gtl': layer(
            'X010000Y010000D03*',
            'X050000Y010000D03*'
        ),
        'made/board-B_Cu.gbl': layer('X030000Y020000D03*'),
        'made/board-Edge_Cuts.gm1': layer(
            'X000000Y000000D02*',
            'X080000Y000000D01*',
            'X080000Y040000D01*',
            'X000000Y040000D01*',
            'X000000Y000000D01*'
        )
    },
    CircuitJSON: {
        'made/board.json': JSON.stringify(
            FakeSharedReferenceBoards.circuitJson()
        )
    }
}

/**
 * Prepares a scene the way the worker does.
 * @param {object} documentModel Document of the page.
 * @returns {Promise<{ scene: object, message: object }>}
 */
const prepareInWorker = async (documentModel) => {
    const message = structuredClone(
        EcadScene3dService.workerDocument(documentModel)
    )
    return {
        message,
        scene: await EcadScene3dService.prepare(message, {
            ownership: 'exclusive'
        })
    }
}

for (const [format, files] of Object.entries(FILES)) {
    test(`The 3D scene of ${format} boards needs only a part of the document`, async () => {
        const [{ documentModel }] = await FakePartDocuments.open(files)
        const before = JSON.stringify(documentModel)

        const { scene, message } = await prepareInWorker(documentModel)

        assert.ok(scene.board)
        assert.deepEqual(scene, await EcadScene3dService.prepare(documentModel))
        assert.equal(JSON.stringify(documentModel), before)
        // Only documents of other formats retain what they were read from.
        const retains = Object.keys(documentModel.extensions).length > 0
        assert.equal(JSON.stringify(message).length < before.length, retains)
    })
}

test('Documents of older sessions reach the 3D worker as they are', async () => {
    for (const documentModel of [
        FakeSharedReferenceBoards.altium(),
        { kind: 'pcb', pcb: {} }
    ]) {
        assert.equal(
            EcadScene3dService.workerDocument(documentModel),
            documentModel
        )
    }
    const documentModel = FakeSharedReferenceBoards.altium()
    const { scene } = await prepareInWorker(documentModel)
    assert.deepEqual(scene, await EcadScene3dService.prepare(documentModel))
})

test('Adopted elements serve like a complete context', async () => {
    const [{ documentModel }] = await FakePartDocuments.open(FILES.KiCad)
    const complete = EcadCircuitJsonContext.prepare(documentModel)
    const copy = structuredClone(documentModel)

    const context = EcadCircuitJsonContext.adoptElements(copy, {
        indexes: ['elements']
    })

    assert.deepEqual(context.model, complete.model)
    // Everybody who asks for this document later gets the same context.
    assert.equal(EcadCircuitJsonContext.prepare(copy).model, context.model)
    assert.equal(
        EcadCircuitJsonContext.adoptElements(copy).model,
        context.model
    )
    assert.throws(() => EcadCircuitJsonContext.adoptElements({ pcb: {} }), {
        name: 'TypeError'
    })
})
