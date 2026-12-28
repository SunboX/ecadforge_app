import assert from 'node:assert/strict'
import test from 'node:test'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { PcbLayerVisibilityModel } from '../../src/core/PcbLayerVisibilityModel.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const FILES = {
    'made/board.kicad_pcb': FakeViewerPage.BOARD,
    'made/other.kicad_pcb': FakeViewerPage.BOARD,
    'made/sheet.kicad_sch': FakeViewerPage.SHEET
}
const BOARD = 'document-0'
const OTHER_BOARD = 'document-1'
const SHEET = 'document-2'

/** @returns {Promise<{ id: string, documentModel: object }[]>} */
const openDocuments = () => FakeViewerPage.open(FILES)

/**
 * Shows one state after the other and compares each with a new page.
 * @param {FakeViewerPage} viewer Page.
 * @param {object[]} states Changed fields of each state.
 * @returns {{ keptDrawings: boolean[] }}
 */
const showAll = (viewer, states) => {
    const keptDrawings = states.map((state) => {
        const drawing = viewer.drawing
        viewer.show(state)
        assert.deepEqual(viewer.markup(), viewer.fresh(), JSON.stringify(state))
        return viewer.drawing === drawing
    })
    return { keptDrawings }
}

test('AppView keeps a board drawing whatever is selected or hidden', async () => {
    const documents = await openDocuments()
    const viewer = new FakeViewerPage(documents, { activeView: 'pcb' })
    viewer.show({ activeDocumentId: BOARD })
    const layers = PcbLayerVisibilityModel.resolveLayers(
        documents[0].documentModel
    ).map((layer, index) =>
        PcbLayerVisibilityModel.resolveLayerKey(layer, index)
    )
    const only = (value) => ({ [BOARD]: value })
    const net = (name) =>
        only(
            NetSelectionModel.resolveDocumentNetKey(
                documents[0].documentModel,
                name
            )
        )

    const { keptDrawings } = showAll(viewer, [
        { selectedPcbComponents: only('R1') },
        { selectedNets: net('N$1') },
        { selectedPcbComponents: only('R2'), selectedNets: net('GND') },
        { hiddenPcbLayers: only([layers[0]]) },
        { hiddenPcbLayers: only(layers.slice(1)) },
        { hiddenPcbObjects: only(['tracks']) },
        { pcbObjectOpacities: only({ tracks: 40, pads: 70 }) },
        { hiddenPcbObjects: {}, pcbObjectOpacities: {} },
        { hiddenPcbLayers: {} },
        { selectedPcbComponents: {}, selectedNets: net('A&B <1>') },
        { selectedNets: {} },
        { activeSidebarTab: 'nets' },
        { activeSidebarTab: 'layers' }
    ])

    assert.deepEqual(
        keptDrawings,
        keptDrawings.map(() => true)
    )
})

test('AppView draws a board anew for another file or language', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb'
    })
    viewer.show({ activeDocumentId: BOARD })

    const { keptDrawings } = showAll(viewer, [
        { locale: 'de' },
        { activeDocumentId: OTHER_BOARD },
        { activeDocumentId: SHEET, activeView: 'schematic' },
        { activeDocumentId: BOARD, activeView: 'pcb' }
    ])

    assert.deepEqual(keptDrawings, [false, false, false, false])
    viewer.show({ activeDocumentId: null })
    assert.equal(viewer.drawing, null)
})

test('AppView turns the board over to a part on its bottom', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb'
    })
    const side = () =>
        viewer.content
            .querySelector('.pcb-view')
            .getAttribute('data-pcb-view-active-side')
    viewer.show({ activeDocumentId: BOARD })
    assert.equal(side(), 'top')

    showAll(viewer, [{ selectedPcbComponents: { [BOARD]: 'C&1' } }])
    assert.equal(side(), 'bottom')

    // The next board opens on the side that was in view.
    viewer.show({ activeDocumentId: OTHER_BOARD })
    assert.equal(side(), 'bottom')

    showAll(viewer, [
        {
            activeDocumentId: BOARD,
            selectedPcbComponents: { [BOARD]: 'R1' }
        }
    ])
    assert.equal(side(), 'top')
})

test('AppView keeps a sheet whatever is selected on it', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'schematic'
    })
    viewer.show({ activeDocumentId: SHEET })
    const net = viewer.content
        .querySelector('[data-schematic-net-name]')
        .getAttribute('data-schematic-net-name')
    const only = (value) => ({ [SHEET]: value })

    const { keptDrawings } = showAll(viewer, [
        { selectedPcbComponents: only('U1') },
        { selectedPcbComponents: only('U2'), selectedNets: only(net) },
        { selectedPcbComponents: only('unknown') },
        { selectedPcbComponents: {} },
        { selectedNets: {} },
        { activeSidebarTab: 'nets' }
    ])

    assert.deepEqual(
        keptDrawings,
        keptDrawings.map(() => true)
    )
})

test('AppView keeps the zoom and moves to a part chosen elsewhere', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb'
    })
    viewer.show({ activeDocumentId: BOARD })
    const svg = viewer.drawing
    svg.box = { left: 0, top: 0, width: 800, height: 600 }
    const whole = svg.getAttribute('viewBox')
    for (let step = 0; step < 5; step += 1) {
        svg.dispatch('wheel', { deltaY: -1, clientX: 400, clientY: 300 })
    }
    const zoomed = svg.getAttribute('viewBox')
    assert.notEqual(zoomed, whole)

    viewer.show({ selectedPcbComponents: { [BOARD]: 'R1' } })

    const centered = svg.getAttribute('viewBox')
    const [x, y, width, height] = centered.split(' ').map(Number)
    assert.deepEqual([width, height], zoomed.split(' ').slice(2).map(Number))
    // The part lies at 60, 60.
    assert.ok(Math.abs(x + width / 2 - 60) < 1)
    assert.ok(Math.abs(y + height / 2 - 60) < 1)

    svg.dispatch('wheel', { deltaY: -1, clientX: 100, clientY: 100 })
    const moved = svg.getAttribute('viewBox')
    assert.notEqual(moved, centered)
    viewer.show({ hiddenPcbObjects: { [BOARD]: ['tracks'] } })
    viewer.show({ selectedNets: { [BOARD]: 'GND' } })
    // Other changes leave the part of the board in view alone.
    assert.equal(viewer.drawing, svg)
    assert.equal(svg.getAttribute('viewBox'), moved)
})

test('AppView replaces only the rows that differ in the sidebar', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb'
    })
    viewer.show({ activeDocumentId: BOARD })
    const rows = viewer.rail.querySelectorAll('[data-pcb-component-key]')
    assert.ok(rows.length >= 3)

    viewer.show({ selectedPcbComponents: { [BOARD]: 'R2' } })

    const next = viewer.rail.querySelectorAll('[data-pcb-component-key]')
    assert.deepEqual(next, rows)
    assert.deepEqual(viewer.markup(), viewer.fresh())
})

test('Nets with special characters in their names light up', async () => {
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb',
        activeSidebarTab: 'nets'
    })
    viewer.show({ activeDocumentId: BOARD })
    const shapes = (name) =>
        viewer.drawing
            .querySelectorAll('[data-net]')
            .filter((node) => node.getAttribute('data-net') === name)
    const rows = viewer.rail.querySelectorAll('[data-pcb-net-key]')
    const names = ['A&B <1>', 'GND', 'N$1']

    assert.deepEqual(
        rows.map(
            (row) =>
                row.querySelector('.viewer-sidebar__component-ref').textContent
        ),
        names
    )
    const keys = rows.map((row) => row.getAttribute('data-pcb-net-key'))
    for (const [index, name] of names.entries()) {
        assert.ok(shapes(name).length > 0, name)
        viewer.show({ selectedNets: { [BOARD]: keys[index] } })
        assert.ok(
            shapes(name).every((node) =>
                node.classList.contains('pcb-net-highlight')
            ),
            name
        )
        assert.equal(
            viewer.drawing.querySelectorAll('.pcb-net-highlight').length,
            shapes(name).length
        )
    }
})

test('The file of a measured area shows the net that is lit', async (t) => {
    const files = []
    t.mock.method(URL, 'createObjectURL', (blob) => files.push(blob) && 'blob:')
    t.mock.method(URL, 'revokeObjectURL', () => {})
    const viewer = new FakeViewerPage(await openDocuments(), {
        activeView: 'pcb'
    })
    viewer.page.defaultView.getComputedStyle = () => ({
        getPropertyValue: () => ''
    })
    viewer.show({ activeDocumentId: BOARD, selectedNets: { [BOARD]: 'GND' } })
    // The glow is as wide as the screen shows it, not as copper on the board.
    const lit = viewer.drawing
        .querySelectorAll('.pcb-net-highlight')
        .filter((shape) => !shape.closest('.pcb-net-spotlight__glow')).length
    const press = (selector) =>
        viewer.content.querySelector(selector).dispatch('click')

    press('[data-pcb-measure-tool="bounds"]')
    for (const clientX of [100, 700]) {
        viewer.drawing.box = { left: 0, top: 0, width: 800, height: 600 }
        viewer.drawing.dispatch('click', { button: 0, clientX, clientY: 300 })
    }
    press('[data-pcb-measure-action="export-svg"]')

    assert.equal(files.length, 1)
    const markup = await files[0].text()
    assert.ok(lit > 0)
    assert.equal(markup.match(/class="[^"]*\bpcb-net-highlight"/g)?.length, lit)
    assert.match(markup, /class="pcb-net-spotlight__veil"/)
    assert.doesNotMatch(
        markup,
        /svg-paint-cover|class="pcb-net-spotlight__glow"/
    )
})

test('Drawings in the page carry no data that nothing reads', async () => {
    const viewer = new FakeViewerPage(await openDocuments())

    for (const [activeDocumentId, activeView] of [
        [BOARD, 'pcb'],
        [SHEET, 'schematic']
    ]) {
        viewer.show({ activeDocumentId, activeView })
        assert.ok(viewer.drawing)
        // Reporting an element would also print the whole page around it.
        assert.equal(viewer.drawing.querySelectorAll('metadata').length, 0)
    }
})
