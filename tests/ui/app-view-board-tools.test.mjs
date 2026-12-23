import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbLayerVisibilityModel } from '../../src/core/PcbLayerVisibilityModel.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const BOARD = 'document-0'

/**
 * Opens a page that shows a board.
 * @returns {Promise<FakeViewerPage>}
 */
const openBoard = async () => {
    const viewer = new FakeViewerPage(
        await FakeViewerPage.open({
            'made/board.kicad_pcb': FakeViewerPage.BOARD
        }),
        { activeView: 'pcb' }
    )
    viewer.show({ activeDocumentId: BOARD })
    viewer.drawing.box = { left: 0, top: 0, width: 800, height: 600 }
    return viewer
}

/**
 * Clicks a place of the drawing.
 * @param {FakeViewerPage} viewer Page.
 * @param {number} clientX Place.
 * @param {number} clientY Place.
 * @returns {void}
 */
const clickDrawing = (viewer, clientX, clientY) => {
    viewer.drawing.dispatch('click', { clientX, clientY, button: 0 })
}

/**
 * Returns the marks and buttons of a measurement.
 * @param {FakeViewerPage} viewer Page.
 * @returns {{ marks: string, tools: string }}
 */
const measurement = (viewer) => ({
    marks:
        viewer.content.querySelector('.pcb-measurement-overlay')?.outerHTML ||
        '',
    tools:
        viewer.content.querySelector('[data-pcb-measure-action]')?.parentElement
            .outerHTML || ''
})

test('A measured area stays while parts, nets, and layers are chosen', async () => {
    const viewer = await openBoard()
    viewer.content
        .querySelector('[data-pcb-measure-tool="bounds"]')
        .dispatch('click')
    clickDrawing(viewer, 300, 200)
    clickDrawing(viewer, 500, 400)
    const { drawing } = viewer
    const measured = measurement(viewer)
    assert.notEqual(measured.marks, '')
    assert.notEqual(measured.tools, '')

    const only = (value) => ({ [BOARD]: value })
    for (const state of [
        { selectedNets: only('GND') },
        { hiddenPcbObjects: only(['tracks']) },
        { hiddenPcbLayers: only(['F.Cu']) },
        { selectedPcbComponents: only('R1') }
    ]) {
        viewer.show(state)
        assert.equal(viewer.drawing === drawing, true, JSON.stringify(state))
        assert.deepEqual(measurement(viewer), measured, JSON.stringify(state))
    }

    viewer.content
        .querySelector('[data-pcb-measure-tool="clear"]')
        .dispatch('click')
    assert.deepEqual(measurement(viewer), { marks: '', tools: '' })
    assert.equal(viewer.drawing === drawing, true)
})

test('Number keys switch the layers that the shown state hides', async () => {
    const viewer = await openBoard()
    const received = []
    viewer.view.bindPcbLayerVisibilityChange?.((change) =>
        received.push(change)
    )
    const [first] = PcbLayerVisibilityModel.resolveLayers(
        viewer.snapshot.documentModel
    ).map((layer, index) =>
        PcbLayerVisibilityModel.resolveLayerKey(layer, index)
    )
    const press = () => {
        received.length = 0
        viewer.page.body.dispatch('keydown', { key: '1' })
        return received.map(({ layerKey, visible }) => [layerKey, visible])
    }

    assert.deepEqual(press(), [[first, false]])
    viewer.show({ hiddenPcbLayers: { [BOARD]: [first] } })
    assert.deepEqual(press(), [[first, true]])
    viewer.show({ hiddenPcbLayers: {} })
    assert.deepEqual(press(), [[first, false]])
})
