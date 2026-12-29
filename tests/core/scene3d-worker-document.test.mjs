import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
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
            ownership: 'received'
        })
    }
}

/**
 * Sends one message to the 3D worker, which runs in this realm.
 * @param {object} data Message.
 * @returns {Promise<object>} The last message of the worker.
 */
const askWorker = async (data) => {
    const messages = []
    globalThis.postMessage = (message) => messages.push(message)
    if (!askWorker.listener) {
        globalThis.addEventListener = (type, handler) => {
            if (type === 'message') askWorker.listener = handler
        }
        await import('../../src/workers/pcb-scene3d.worker.mjs')
    }
    askWorker.listener({
        data: { type: 'scene3d:prepare', requestId: 'request-1', ...data }
    })
    while (!/:(success|error)$/u.test(messages.at(-1)?.type)) {
        await new Promise((resolve) => setTimeout(resolve))
    }
    return messages.at(-1)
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

test('Rows and layers that no scene shows stay on the page', async () => {
    const [{ documentModel: board }] = await FakePartDocuments.open(FILES.KiCad)
    const { model } = EcadScene3dService.workerDocument(board)
    const sent = new Set(model.map(({ type }) => type))
    const kept = new Set(
        board.model.map(({ type }) => type).filter((type) => !sent.has(type))
    )
    assert.deepEqual([...kept].sort(), [
        'pcb_fabrication_note_text',
        'pcb_port',
        'source_net',
        'source_port',
        'source_trace'
    ])
    // Only the name needed for selection travels with the copper.
    assert.deepEqual(
        model.map(({ selectionNetName, ...row }) => row),
        board.model.filter(({ type }) => !kept.has(type))
    )
    const { scene } = await prepareInWorker(board)
    assert.deepEqual(
        scene.detail.tracks.map((track) => track.selectionNetName).sort(),
        ['A&B <1>', 'N$1']
    )
    assert.equal(scene.detail.vias[0].selectionNetName, 'GND')
    assert.deepEqual(
        scene.detail.pads.map((pad) => pad.selectionNetName).sort(),
        // The three unplated mounting holes have no electrical connection.
        [
            'A&B <1>',
            'A&B <1>',
            'GND',
            'GND',
            'N$1',
            'N$1',
            undefined,
            undefined,
            undefined
        ]
    )

    const flash = layer('X010000Y010000D03*')
    const [{ documentModel: plates }] = await FakePartDocuments.open({
        ...FILES.Gerber,
        'made/board-In1_Cu.g2': flash,
        'made/board-F_Mask.gts': flash,
        'made/board-F_Silkscreen.gto': flash,
        'made/board-F_Paste.gtp': flash,
        'made/board-F_Fab.gbr': flash
    })
    const message = EcadScene3dService.workerDocument(plates)
    const shapes = (documentModel) =>
        Object.fromEntries(
            documentModel.extensions.gerber.native.pcb.fabrication.layers.map(
                ({ fileName, primitives }) => [
                    fileName.replace(/^.*board-/u, ''),
                    primitives.length
                ]
            )
        )
    assert.deepEqual(shapes(message), {
        ...shapes(plates),
        'In1_Cu.g2': 0,
        'F_Paste.gtp': 0,
        'F_Fab.gbr': 0
    })
    assert.equal(shapes(plates)['F_Paste.gtp'], 1)
    assert.equal(message.model.length, 0)
})

test('The 3D worker does not check rows that the page has checked', async () => {
    const [{ documentModel }] = await FakePartDocuments.open(FILES.KiCad)
    const copy = () =>
        structuredClone(EcadScene3dService.workerDocument(documentModel))

    const answer = await askWorker({ documentModel: copy() })
    assert.equal(answer.type, 'scene3d:success')
    assert.deepEqual(
        answer.sceneDescription,
        EcadScene3dService.viewScene(
            await EcadScene3dService.prepare(documentModel)
        )
    )

    // A check refuses this row. No page sends one, because it has checked it.
    const other = copy()
    other.model.push({ type: 'source_project_metadata', name: 7 })
    const twin = structuredClone(other)
    assert.equal(
        (await askWorker({ documentModel: other })).type,
        'scene3d:success'
    )
    await assert.rejects(
        EcadScene3dService.prepare(twin, { ownership: 'exclusive' }),
        /source_project_metadata/u
    )

    // Nobody has checked bare rows without the envelope of a document.
    const { type, message } = await askWorker({ documentModel: twin.model })
    assert.equal(type, 'scene3d:error')
    assert.match(message, /source_project_metadata/u)
})

test('A view gets the whole scene, except for notes that it never looks at', async () => {
    const [{ documentModel }] = await FakePartDocuments.open(FILES.Altium)
    const { scene } = await prepareInWorker(documentModel)
    // What the reader writes about the pads and vias of native boards.
    Object.assign(scene.detail.pads[0], {
        cornerRadiusByLayer: [0, 0],
        fullStackLayerEntries: [{ layer: 1 }],
        holeGeometry: { shape: 'round' },
        innerLayerShapes: [1, 1],
        innerLayerSizes: [{ x: 40, y: 40 }],
        layerOffsets: [{ x: 0, y: 0 }],
        layerShapes: [1, 1],
        maskExpansion: { solder: 4 },
        middleLayerPads: [{ layer: 2 }],
        padCache: { planes: 1 },
        padShapeNames: { top: 'round' }
    })
    scene.detail.vias = [{ x: 700, y: 500, diameterByLayer: [24, 24] }]

    const message = EcadScene3dService.viewScene(structuredClone(scene))

    const leftOut = new Set()
    for (const list of ['pads', 'vias']) {
        for (const [index, row] of scene.detail[list].entries()) {
            const sent = message.detail[list][index]
            for (const [name, value] of Object.entries(row)) {
                if (sent[name] !== undefined || value === undefined) continue
                leftOut.add(name)
                sent[name] = value
            }
        }
    }
    assert.deepEqual(message, scene)
    assert.ok(leftOut.has('padCache'))
    assert.ok(leftOut.has('diameterByLayer'))
    const folder = new URL(
        '../../node_modules/pcb-scene3d-viewer/src/',
        import.meta.url
    )
    for (const file of await readdir(folder)) {
        const code = file.endsWith('.mjs')
            ? await readFile(new URL(file, folder), 'utf8')
            : ''
        for (const name of leftOut) {
            assert.ok(!code.includes(name), `${file} reads ${name}`)
        }
    }
})

test('Scenes of other formats reach a view as they are', async () => {
    for (const format of ['KiCad', 'Gerber', 'CircuitJSON']) {
        const [{ documentModel }] = await FakePartDocuments.open(FILES[format])
        const scene = await EcadScene3dService.prepare(documentModel)
        assert.deepEqual(
            EcadScene3dService.viewScene(structuredClone(scene)),
            scene
        )
    }
})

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

for (const name of ['adoptElements', 'adoptReceivedElements']) {
    test(`Elements serve like a complete context after ${name}`, async () => {
        const [{ documentModel }] = await FakePartDocuments.open(FILES.KiCad)
        const complete = EcadCircuitJsonContext.prepare(documentModel)
        const copy = structuredClone(documentModel)

        const context = await EcadCircuitJsonContext[name](copy)

        assert.deepEqual(context.model, complete.model)
        // Everybody who asks for this document later gets the same context.
        assert.equal(EcadCircuitJsonContext.prepare(copy).model, context.model)
        assert.equal(
            (await EcadCircuitJsonContext[name](copy)).model,
            context.model
        )
        await assert.rejects(
            async () => EcadCircuitJsonContext[name]({ pcb: {} }),
            { name: 'TypeError' }
        )
    })
}
