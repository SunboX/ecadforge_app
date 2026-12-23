import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewSchematicPanelRenderer } from '../../src/ui/AppViewSchematicPanelRenderer.mjs'
import { SchematicViewController } from '../../src/ui/SchematicViewController.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { FakePage } from '../helpers/FakePage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const NET = '[data-schematic-net-name]'
const SYMBOL = '[data-schematic-component-key="U2"]'

/** @returns {Promise<object>} Frozen document with two symbols and a net. */
const openSheet = async () => {
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/sheet.kicad_sch': FakeViewerPage.SHEET
    })
    return documentModel
}

/**
 * Shows a sheet.
 * @param {object} documentModel Document.
 * @param {object} [options] Options of the controller.
 * @returns {{ content: any, controller: SchematicViewController, changes: object[], svg: () => any, viewBox: () => number[] }}
 */
const showSheet = (documentModel, options = {}) => {
    const content = FakePage.mount()
    const changes = []
    const controller = new SchematicViewController(content, documentModel, {
        documentId: 'sheet',
        onComponentSelectionChange: (...change) => changes.push(change),
        onNetSelectionChange: (...change) => changes.push(change),
        ...options
    })
    const svg = () => content.querySelector('.schematic-svg')
    svg().box = { left: 0, top: 0, width: 800, height: 600 }
    return {
        content,
        controller,
        changes,
        svg,
        viewBox: () => svg().getAttribute('viewBox').split(' ').map(Number)
    }
}

/** @param {any} node Zoomed drawing. */
const zoomIn = (node) => {
    for (let step = 0; step < 60; step += 1) {
        node.dispatch('wheel', { deltaY: -1, clientX: 1, clientY: 1 })
    }
}

test('SchematicViewController shows a selection like a new view', async () => {
    const documentModel = await openSheet()
    const { content, controller, svg } = showSheet(documentModel)
    const drawing = svg()
    const net = content
        .querySelector(NET)
        .getAttribute('data-schematic-net-name')

    for (const [selectedComponentKey, selectedNetName] of [
        ['U1', ''],
        ['U2', net],
        ['', net],
        ['missing', 'missing'],
        ['', '']
    ]) {
        assert.equal(
            controller.update({ selectedComponentKey, selectedNetName }),
            true
        )
        assert.equal(svg(), drawing)
        assert.equal(
            content.innerHTML,
            FakePage.mount(
                `<i>${SchematicViewRenderer.render(documentModel, selectedComponentKey, selectedNetName)}</i>`
            ).innerHTML
        )
    }
    controller.dispose()
})

test('SchematicViewController moves only to another symbol out of sight', async () => {
    const { controller, svg, viewBox } = showSheet(await openSheet())
    zoomIn(svg())
    const corner = viewBox()

    controller.update({ selectedComponentKey: 'U2' })
    const centered = viewBox()
    assert.deepEqual(centered.slice(2), corner.slice(2))
    assert.notDeepEqual(centered, corner)

    // The same symbol does not pull the view back later on.
    zoomIn(svg())
    const moved = viewBox()
    controller.update({ selectedComponentKey: 'U2', selectedNetName: 'x' })
    assert.deepEqual(viewBox(), moved)

    controller.update({ selectedComponentKey: '' })
    assert.deepEqual(viewBox(), moved)
    controller.dispose()
})

test('SchematicViewController restores a view and still knows the sheet', async () => {
    const documentModel = await openSheet()
    const [, , wholeWidth, wholeHeight] = showSheet(documentModel).viewBox()
    const { controller, svg, viewBox } = showSheet(documentModel, {
        preservedViewBox: '10 20 40 30'
    })
    assert.deepEqual(viewBox(), [10, 20, 40, 30])

    for (let step = 0; step < 400; step += 1) {
        svg().dispatch('wheel', { deltaY: 1, clientX: 1, clientY: 1 })
    }

    const [, , width, height] = viewBox()
    assert.ok(width > wholeWidth && height > wholeHeight)
    controller.dispose()
})

test('SchematicViewController reports a click as one pair of changes', async () => {
    const { content, controller, changes, svg } = showSheet(await openSheet())
    const net = content.querySelector(NET)

    content.querySelector(SYMBOL).dispatch('click')
    net.dispatch('click')
    svg().dispatch('click')

    const change = (key, value) => ({
        documentId: 'sheet',
        [key]: value,
        source: 'schematic'
    })
    const followed = { isFollowed: true }
    assert.deepEqual(changes, [
        [change('componentKey', 'U2'), followed],
        [change('netName', '')],
        [change('componentKey', ''), followed],
        [change('netName', net.getAttribute('data-schematic-net-name'))],
        [change('componentKey', ''), followed],
        [change('netName', '')]
    ])

    changes.length = 0
    controller.dispose()
    content.querySelector(SYMBOL).dispatch('click')
    assert.deepEqual(changes, [])
    assert.equal(svg().listenerCount, 0)
})

test('A symbol click stands alone when nobody asks for nets', async () => {
    const { content, controller, changes } = showSheet(await openSheet(), {
        onNetSelectionChange: null
    })

    content.querySelector(SYMBOL).dispatch('click')

    assert.equal(changes.length, 1)
    assert.deepEqual(changes[0][1], { isFollowed: false })
    controller.dispose()
})

test('The sheet panel keeps its view for selections alone', async () => {
    const documentModel = await openSheet()
    const content = FakePage.mount()
    const snapshot = {
        activeView: 'schematic',
        activeDocumentId: 'sheet',
        documentModel,
        selectedPcbComponents: {},
        selectedNets: {}
    }
    const controller = AppViewSchematicPanelRenderer.render({
        contentNode: content,
        snapshot,
        preservedViewBox: '',
        onComponentSelectionChange: () => {},
        onNetSelectionChange: null
    })
    const show = (patch) =>
        AppViewSchematicPanelRenderer.show(content, controller, {
            ...snapshot,
            ...patch
        })

    assert.equal(show({}), true)
    assert.equal(show({ selectedPcbComponents: { sheet: 'U1' } }), true)
    assert.ok(content.querySelector('.schematic-symbol-highlight'))
    // Selections in other documents do not concern the sheet.
    assert.equal(show({ selectedNets: { other: 'GND' } }), true)
    assert.equal(content.querySelector('.schematic-symbol-highlight'), null)

    assert.equal(show({ activeView: 'pcb' }), false)
    assert.equal(show({ activeDocumentId: 'other' }), false)
    assert.equal(show({ documentModel: { ...documentModel } }), false)
    assert.equal(
        AppViewSchematicPanelRenderer.show(content, null, {
            ...snapshot,
            selectedNets: { sheet: 'GND' }
        }),
        false
    )

    AppViewSchematicPanelRenderer.clear(content)
    assert.equal(show({}), false)
    controller.dispose()
})
