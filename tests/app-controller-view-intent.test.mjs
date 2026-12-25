import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerRecentDocuments } from '../src/AppControllerRecentDocuments.mjs'
import { AppControllerViewIntent } from '../src/AppControllerViewIntent.mjs'
import { FakeViewerPage } from './helpers/FakeViewerPage.mjs'

const BOARD = { pcb: {}, model: [] }
const SHEET = { schematic: {}, model: [] }

/**
 * Tells what the view prepares when somebody reaches a tab.
 * @param {string} viewName View of the tab.
 * @param {object} snapshot Differences to an open sheet with a board beside it.
 * @returns {object[]}
 */
function prepare(viewName, snapshot = {}) {
    const requests = []
    AppControllerViewIntent.prepare(
        viewName,
        {
            activeView: 'schematic',
            activeDocumentId: 'sheet',
            documents: [
                { id: 'sheet', documentModel: SHEET },
                { id: 'board', documentModel: BOARD }
            ],
            sessionAssets: [{ name: 'part.wrl' }],
            autoSearchMissingModels: false,
            ...snapshot
        },
        new AppControllerRecentDocuments(),
        { prepareScene3d: (request) => requests.push(request) }
    )
    return requests
}

test('the 3D tab prepares the scene of the board that it would show', () => {
    assert.deepEqual(prepare('3d'), [
        {
            documentModel: BOARD,
            sessionAssets: [{ name: 'part.wrl' }],
            autoSearchMissingModels: false
        }
    ])
})

test('a 3D view gets the files of its own board, prepared and opened', async () => {
    const documents = await FakeViewerPage.open({
        'one/board.kicad_pcb': FakeViewerPage.BOARD,
        'two/board.kicad_pcb': FakeViewerPage.BOARD
    })
    const files = documents.map((_entry, index) => ({
        name: 'body.wrl',
        relativePath: '3d/body.wrl',
        file: new Uint8Array([index]),
        format: 'wrl',
        openings: [index + 1]
    }))
    const opened = []
    const viewer = new FakeViewerPage(
        documents.map((entry, index) => ({ ...entry, opening: index + 1 })),
        { sessionAssets: files },
        {
            createScene3dController: (_viewport, _documentModel, options) => {
                opened.push(options.sessionAssets)
                return { dispose: () => {} }
            }
        }
    )

    for (const [index, { id }] of documents.entries()) {
        viewer.show({ activeDocumentId: id, activeView: 'pcb' })
        const [prepared] = prepare('3d', viewer.snapshot)
        viewer.show({ activeView: '3d' })

        assert.deepEqual(prepared.sessionAssets, [files[index]])
        assert.deepEqual(opened[index], [files[index]])
    }
})

test('nothing is prepared for other tabs, an open 3D view, or sheets alone', () => {
    assert.deepEqual(prepare('pcb'), [])
    assert.deepEqual(prepare('3d', { activeView: '3d' }), [])
    assert.deepEqual(
        prepare('3d', { documents: [{ id: 'sheet', documentModel: SHEET }] }),
        []
    )
    assert.deepEqual(prepare('3d', { activeDocumentId: '', documents: [] }), [])
})

test('very large boards wait for a click', () => {
    const huge = { pcb: {}, model: { length: 1000000 } }
    assert.deepEqual(
        prepare('3d', { documents: [{ id: 'huge', documentModel: huge }] }),
        []
    )
})
