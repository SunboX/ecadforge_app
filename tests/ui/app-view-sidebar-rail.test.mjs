import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const BOARD = 'document-0'

/**
 * Opens a page that shows a board and its sidebar.
 * @param {object} [state] Fields of the app state.
 * @param {object} [options] Options of the view.
 * @returns {Promise<FakeViewerPage>}
 */
const openBoard = async (state = {}, options = {}) => {
    const viewer = new FakeViewerPage(
        await FakeViewerPage.open({
            'made/board.kicad_pcb': FakeViewerPage.BOARD
        }),
        { activeView: 'pcb' },
        options
    )
    viewer.show({ activeDocumentId: BOARD, ...state })
    return viewer
}

test('The sidebar keeps its elements and the focus when a part is chosen', async () => {
    const viewer = await openBoard()
    const row = viewer.rail.querySelector('[data-pcb-component-key="R2"]')
    const sidebar = viewer.rail.firstElementChild
    row.focus()

    viewer.show({ selectedPcbComponents: { [BOARD]: 'R2' } })

    assert.equal(viewer.rail.firstElementChild === sidebar, true)
    assert.equal(viewer.page.activeElement === row, true)
    assert.equal(row.getAttribute('aria-pressed'), 'true')
})

test('The sidebar hands the focus to the control that takes its place', async () => {
    const viewer = await openBoard()
    const hide = viewer.rail.querySelector('[data-sidebar-collapse]')
    hide.focus()

    hide.dispatch('click')

    assert.equal(viewer.rail.classList.contains('is-sidebar-collapsed'), true)
    assert.equal(viewer.rail.querySelector('[data-sidebar-tab]'), null)
    const show = viewer.rail.querySelector('[data-sidebar-expand]')
    assert.equal(viewer.page.activeElement === show, true)

    // A state that changes meanwhile is there when the sidebar comes back.
    viewer.show({ selectedPcbComponents: { [BOARD]: 'R1' } })
    assert.equal(viewer.rail.querySelector('[data-sidebar-tab]'), null)
    show.dispatch('click')

    assert.equal(viewer.rail.classList.contains('is-sidebar-collapsed'), false)
    assert.equal(
        viewer.rail
            .querySelector('[data-pcb-component-key="R1"]')
            .getAttribute('aria-pressed'),
        'true'
    )
    assert.deepEqual(viewer.markup(), viewer.fresh())
})

test('The sidebar leaves with the last document and comes back open', async () => {
    const viewer = await openBoard()
    viewer.rail.querySelector('[data-sidebar-collapse]').dispatch('click')

    viewer.show({ activeDocumentId: null })

    assert.equal(viewer.rail.childNodes.length, 0)
    assert.equal(viewer.rail.hasAttribute('hidden'), true)
    assert.equal(viewer.rail.classList.contains('is-sidebar-collapsed'), false)

    viewer.show({ activeDocumentId: BOARD })

    assert.equal(viewer.rail.hasAttribute('hidden'), false)
    assert.notEqual(viewer.rail.querySelector('[data-sidebar-tab]'), null)
    assert.deepEqual(viewer.markup(), viewer.fresh())
})

test('The controls of the 3D view are complete after every change', async () => {
    const controls = '<button type="button">Reset height</button>'
    const viewer = await openBoard(
        {
            activeView: '3d',
            activeSidebarTab: 'model3d',
            selectedPcbComponents: { [BOARD]: 'R1' }
        },
        {
            createScene3dController: () => ({
                setAdjustmentHost: (host) => {
                    if (host) host.innerHTML = controls
                },
                dispose: () => {}
            })
        }
    )
    const shown = () =>
        viewer.rail.querySelector('[data-scene-3d-adjustment-host]').innerHTML
    assert.equal(shown(), controls)

    for (const state of [
        { selectedPcbComponents: { [BOARD]: 'R2' } },
        { selectedNets: { [BOARD]: 'GND' } },
        { activeSidebarTab: 'components' },
        { activeSidebarTab: 'model3d' }
    ]) {
        viewer.show(state)
        if (viewer.snapshot.activeSidebarTab !== 'model3d') continue
        assert.equal(shown(), controls, JSON.stringify(state))
    }
})
