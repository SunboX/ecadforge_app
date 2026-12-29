import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerDeepLinkState } from '../../src/AppControllerDeepLinkState.mjs'
import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { ViewDeepLinkState } from '../../src/ViewDeepLinkState.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { FakeNetBoards } from '../helpers/FakeNetBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

test('3D follows the linked board net and sidebar changes without remounting', async () => {
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': FakeNetBoards.board(['/A-B', '/A_B']),
        'made/sheet.kicad_sch': FakeNetBoards.sheet(['A_B', 'A-B'])
    })
    const [board, sheet] = documents
    const names = NetSelectionModel.resolveDeclaredNets(board.documentModel)
    const key = names.keyOfRawName('/A-B')
    assert.notEqual(key, '/A-B')
    const link = ViewDeepLinkState.build('/', '3d', { netName: key })
    const state = new AppState({
        documents,
        activeDocumentId: board.id,
        activeView: ViewDeepLinkState.resolveView(link),
        parseStatus: 'ready'
    })
    AppControllerDeepLinkState.restoreNet(
        state,
        ViewDeepLinkState.resolveNet(link)
    )

    const shown = []
    const viewer = new FakeViewerPage(
        documents,
        {},
        {
            createScene3dController: () => {
                shown.push('mount')
                return { setSelectedNet: (name) => shown.push(name) }
            }
        }
    )
    viewer.view.bindPcbNetSelectionChange((change) =>
        AppControllerPcbStateHandlers.handleNetSelection(state, change)
    )
    state.subscribe((snapshot, paths) => viewer.view.render(snapshot, paths))
    assert.deepEqual(shown, ['mount', '/A-B'])
    const sheetKey = state.getSnapshot().selectedNets[sheet.id]
    assert.ok(sheetKey)
    assert.notEqual(sheetKey, key)

    const other = names.keyOfRawName('/A_B')
    const row = viewer.rail.querySelector(`[data-pcb-net-key="${other}"]`)
    row.dispatch('click')
    assert.equal(row.getAttribute('aria-pressed'), 'true')
    row.dispatch('click')
    assert.equal(row.getAttribute('aria-pressed'), 'false')
    assert.deepEqual(shown, ['mount', '/A-B', '/A_B', ''])

    state.setValue('activeView', 'pcb')
    AppControllerPcbStateHandlers.handleNetSelection(state, { netName: key })
    state.setValue('activeView', '3d')
    assert.deepEqual(shown, ['mount', '/A-B', '/A_B', '', '/A-B'])

    state.patch({ activeView: 'schematic', activeDocumentId: sheet.id })
    const sheetNames = NetSelectionModel.resolveDeclaredNets(
        sheet.documentModel
    )
    AppControllerPcbStateHandlers.handleNetSelection(state, {
        netName: sheetNames.keyOfRawName('A_B')
    })
    state.patch({ activeView: '3d', activeDocumentId: board.id })
    assert.deepEqual(shown, ['mount', '/A-B', '/A_B', '', '/A-B', '/A_B'])
})
