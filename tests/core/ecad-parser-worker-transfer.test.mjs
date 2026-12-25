import assert from 'node:assert/strict'
import test from 'node:test'

import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const FILES = Object.freeze({
    'board.kicad_pcb': FakeProjectArchives.BOARD,
    'sheet.SchDoc': FakeProjectArchives.SHEET,
    'sheet.PrjPcb': FakeProjectArchives.PROJECT,
    'layer.gtl': FakeProjectArchives.LAYER,
    'parts.circuit.json': FakeProjectArchives.circuit(3)
})

/** Listener of the worker, which registers it only once. */
let workerListener = null

/**
 * Creates the entries of an opened folder.
 * @param {{ [name: string]: string }} [files] Contents by name.
 * @returns {{ name: string, buffer: ArrayBuffer }[]} File entries.
 */
function createEntries(files = FILES) {
    return Object.entries(files).map(([name, text]) => ({
        name,
        buffer: new TextEncoder().encode(text).buffer
    }))
}

/**
 * Runs the parser worker in this realm.
 * @param {(message: object) => void} post Receives its messages.
 * @returns {Promise<(data: object) => Promise<void>>} Sends one message to the worker.
 */
async function startWorker(post) {
    globalThis.addEventListener = (type, handler) => {
        if (type === 'message') workerListener = handler
    }
    globalThis.postMessage = post
    await import('../../src/workers/ecad-parser.worker.mjs')
    return (data) => workerListener({ data })
}

/**
 * Lists the paths of all containers that can still be changed.
 * @param {unknown} root Graph.
 * @returns {string[]} Paths of open containers.
 */
function findOpenContainers(root) {
    const open = []
    const visited = new Set()
    const visit = (value, path) => {
        if (typeof value !== 'object' || value === null) return
        if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return
        if (visited.has(value)) return
        visited.add(value)
        if (!Object.isFrozen(value)) open.push(path)
        for (const key of Object.keys(value))
            visit(value[key], `${path}.${key}`)
    }
    visit(root, 'document')
    return open
}

test('the page seals what the parser worker leaves open', async () => {
    const messages = []
    const send = await startWorker((message) => messages.push(message))
    await send({
        type: 'parse:entries',
        requestId: 'request-1',
        entries: createEntries(),
        reportProgress: true
    })
    const answer = messages.at(-1)
    assert.equal(answer.type, 'parser:success')
    assert.ok(messages.length > 1, 'the worker reports its progress')

    // The worker leaves the source data to the page, which seals its copy.
    const natives = answer.documents
        .map(({ extensions }) => extensions.kicad || extensions.altium)
        .filter((extension) => extension?.native)
    assert.ok(natives.length >= 2)
    for (const { native } of natives) {
        assert.equal(Object.isFrozen(native), false)
    }

    const received =
        await AppControllerParserData.normalizeStructuredCloneParseResultAsync(
            structuredClone(answer)
        )
    const direct = await EcadParserService.parseEntries(createEntries(), {
        worker: false
    })
    assert.equal(received.documents.length, Object.keys(FILES).length)
    assert.deepEqual(received.documents, direct.documents)
    assert.deepEqual(received.diagnostics, direct.diagnostics)
    for (const document of received.documents) {
        assert.deepEqual(findOpenContainers(document.model), [])
        assert.deepEqual(findOpenContainers(document.extensions), [])
    }
})

test('the parser worker sends a wanted drawing ahead of the result', async () => {
    const messages = []
    const send = await startWorker((message) => messages.push(message))
    const request = {
        type: 'parse:entries',
        entries: createEntries({ 'board.kicad_pcb': FILES['board.kicad_pcb'] })
    }
    await send({
        ...request,
        requestId: 'wanted',
        firstDrawing: { adoptPreferredView: true }
    })
    await send({ ...request, requestId: 'plain' })

    assert.deepEqual(
        messages.map(({ type, requestId }) => [type, requestId]),
        [
            ['parser:drawing', 'wanted'],
            ['parser:success', 'wanted'],
            ['parser:success', 'plain']
        ]
    )
    const { drawing } = messages[0]
    assert.equal(drawing.view, 'pcb')
    assert.equal(drawing.fileName, 'board.kicad_pcb')
    assert.match(drawing.markup, /<svg /)
    assert.deepEqual(structuredClone(drawing), drawing)
    assert.deepEqual(messages[1].documents, messages[2].documents)
})

test('the parser worker tells how the load goes on until its result', async () => {
    const messages = []
    const send = await startWorker((message) => messages.push(message))
    await send({
        type: 'parse:entries',
        requestId: 'watched',
        entries: createEntries({ 'board.kicad_pcb': FILES['board.kicad_pcb'] }),
        reportProgress: true,
        firstDrawing: { adoptPreferredView: true }
    })

    const rows = messages.filter(({ type }) => type === 'parser:progress')
    for (const { requestId, progress } of rows) {
        assert.equal(requestId, 'watched')
        assert.ok(progress.fraction >= 0 && progress.rest > 0)
        assert.ok(progress.stepEnd >= progress.fraction)
    }
    const steps = messages.map(({ type, progress }) => progress?.key || type)
    const drawing = steps.indexOf('parser:drawing')
    assert.equal(steps[drawing - 1], 'progress.drawing')
    assert.deepEqual(steps.slice(-2), [
        'progress.preparingView',
        'parser:success'
    ])
})

test('a result that stays in its context is sealed by the parser', async () => {
    const { documents } = await EcadParserService.parseEntries(
        createEntries(),
        { worker: false }
    )
    for (const document of documents) {
        assert.deepEqual(findOpenContainers(document.extensions), [])
    }
})

test('drawings of received documents are the same', async () => {
    const { documents } = await EcadParserService.parseEntries(
        createEntries(),
        { worker: false }
    )
    const received =
        await AppControllerParserData.normalizeStructuredCloneParseResultAsync(
            structuredClone(
                await EcadParserService.parseEntries(createEntries(), {
                    worker: false,
                    transferResult: true
                })
            )
        )
    const draw = (rows) => ({
        board: EcadRendererService.renderPcb(
            rows.find(({ source }) => source.format === 'kicad'),
            { side: 'top' }
        ),
        sheet: EcadRendererService.renderSchematic(
            rows.find(({ source }) => source.fileType === 'schdoc')
        )
    })
    assert.deepEqual(draw(received.documents), draw(documents))
})
