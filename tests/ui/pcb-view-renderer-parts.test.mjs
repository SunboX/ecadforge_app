import assert from 'node:assert/strict'
import test from 'node:test'
import { ManufacturingService } from 'circuitjson-toolkit/manufacturing'
import { PcbLayerVisibilityModel } from '../../src/core/PcbLayerVisibilityModel.mjs'
import { EcadCircuitJsonContext } from '../../src/core/ecad/EcadCircuitJsonContext.mjs'
import { EcadPcbPrimitives } from '../../src/core/ecad/EcadPcbPrimitives.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { ViewerSidebarManufacturingActions } from '../../src/ui/ViewerSidebarManufacturingActions.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Opens a fake board.
 * @param {string} [source] Content of the file.
 * @returns {Promise<object>}
 */
const openBoard = async (source = FakeViewerPage.BOARD) => {
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/board.kicad_pcb': source
    })
    return documentModel
}

/**
 * Prepares the view of a board.
 * @param {object} documentModel Document.
 * @param {{ side?: string, hiddenLayers?: string[], hiddenObjects?: string[], component?: string, opacities?: object, net?: string, view?: object }} [state] Shown state.
 * @returns {any}
 */
const prepare = (documentModel, state = {}) =>
    PcbViewRenderer.prepare(
        documentModel,
        state.side || 'top',
        null,
        state.hiddenLayers || [],
        state.hiddenObjects || [],
        state.component || '',
        state.opacities || {},
        state.net || '',
        state.view || {}
    )

/**
 * Returns the middle of the mark around a part.
 * @param {string} marks Marks of a view.
 * @returns {{ x: number, y: number }}
 */
const markedPlace = (marks) => {
    const [x, y, width, height] =
        /selection-marker__outline" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/
            .exec(marks)
            .slice(1)
            .map(Number)
    return { x: x + width / 2, y: y + height / 2 }
}

/**
 * Tells whether two lengths are about the same. The mark of a part takes in
 * its name as well.
 * @param {number} first Length in millimeters.
 * @param {number} second Length in millimeters.
 * @returns {boolean}
 */
const isNear = (first, second) => Math.abs(first - second) < 2

test('All states of a board side share one drawing', async () => {
    const documentModel = await openBoard()
    const { drawing } = prepare(documentModel)

    for (const state of [
        { component: 'R1' },
        { net: 'GND' },
        { hiddenLayers: ['F.Cu'] },
        { hiddenObjects: ['tracks'], opacities: { pads: 30 } },
        { view: { measurement: { mode: 'distance' } } }
    ]) {
        assert.equal(
            prepare(documentModel, state).drawing === drawing,
            true,
            JSON.stringify(state)
        )
    }

    const bottom = prepare(documentModel, { side: 'bottom' }).drawing
    assert.equal(bottom === drawing, false)
    assert.equal(
        prepare(documentModel, { side: 'bottom', component: 'C&1' }).drawing ===
            bottom,
        true
    )
    assert.equal(prepare(await openBoard()).drawing === drawing, false)
})

test('Chosen nets and parts change their look at once', async () => {
    const documentModel = await openBoard()
    const { styles } = prepare(documentModel, { net: 'GND', component: 'R1' })
    const names = styles.map((style) => style.name)

    assert.ok(names.includes('pcb-net-highlight-style'))
    assert.ok(names.includes('pcb-component-highlight-style'))
    // Each step of a fade would paint the whole board again.
    for (const { name, rules } of styles) {
        assert.doesNotMatch(rules, /transition|animation/u, name)
    }
})

test('A part is marked where it lies, seen from either side', async () => {
    const documentModel = await openBoard()

    for (const side of ['top', 'bottom']) {
        const { drawing, marks } = prepare(documentModel, {
            side,
            component: 'R1'
        })
        const other = prepare(documentModel, { side, component: 'C&1' })
        assert.equal(other.drawing === drawing, true)
        // The parts lie at 60, 60 and 70, 80. From below they are mirrored.
        const [first, second] = [markedPlace(marks), markedPlace(other.marks)]
        assert.equal(isNear(first.y, 60) && isNear(second.y, 80), true, side)
        assert.equal(
            isNear(second.x - first.x, side === 'top' ? 10 : -10),
            true,
            side
        )
    }
    assert.equal(prepare(documentModel, { component: 'X9' }).marks, '')
    assert.equal(prepare(documentModel).marks, '')
})

test('The measuring tool shows a limited number of points to snap to', async () => {
    const count = (parts) =>
        parts.marks.split('class="pcb-measurement-snap-target"').length - 1
    const measuring = { view: { measurement: { mode: 'distance' } } }

    const few = count(prepare(await openBoard(), measuring))
    assert.equal(few > 5 && few < 160, true)

    const large = await openBoard(
        FakePartDocuments.board(
            Array.from({ length: 150 }, (_, index) =>
                FakePartDocuments.footprint({
                    reference: `R${index + 1}`,
                    x: 20 + (index % 15) * 6,
                    y: 20 + Math.floor(index / 15) * 6,
                    pads: [
                        ['1', -1, 0, 0, 1, 0.5],
                        ['2', 1, 0, 0, 1, 0.5]
                    ]
                })
            )
        )
    )
    assert.equal(EcadPcbPrimitives.resolve(large).anchors.length > 160, true)
    assert.equal(count(prepare(large, measuring)), 160)
    assert.equal(count(prepare(large)), 0)
})

test('Layer lists are kept for opened documents only', async () => {
    const documentModel = await openBoard()
    assert.equal(
        PcbLayerVisibilityModel.resolveLayerGroups(documentModel) ===
            PcbLayerVisibilityModel.resolveLayerGroups(documentModel),
        true
    )

    const changing = {
        kind: 'pcb',
        pcb: { layers: [{ name: 'Top Layer', layerId: 1 }] }
    }
    const layerCount = () =>
        PcbLayerVisibilityModel.resolveLayers(changing).length
    assert.equal(layerCount(), 1)
    changing.pcb.layers.push({ name: 'Bottom Layer', layerId: 32 })
    assert.equal(layerCount(), 2)
})

test('The list of manufacturing files is the one of the shared context', async (t) => {
    const documentModel = await openBoard()
    const list = t.mock.method(ManufacturingService, 'listExports')

    const actions = ViewerSidebarManufacturingActions.build(documentModel)

    assert.equal(actions.length > 0, true)
    assert.equal(list.mock.callCount(), 1)
    assert.equal(
        list.mock.calls[0].arguments[0] ===
            EcadCircuitJsonContext.prepare(documentModel),
        true
    )
    assert.deepEqual(
        actions.map(({ attribute }) => attribute),
        ManufacturingService.listExports(documentModel)
            .filter(({ status }) => status === 'available')
            .map(({ id }) => `data-pcb-assembly-export-format="${id}"`)
    )
})
