import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadGerberFabrication } from '../../src/core/ecad/EcadGerberFabrication.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Opens a Gerber package.
 * @returns {Promise<object>}
 */
const openPackage = async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.FILES
    )
    return documentModel
}

/**
 * Prepares the board view of a package.
 * @param {object} documentModel Opened package.
 * @param {{ side?: 'top' | 'bottom', hiddenLayers?: string[] }} [state] State of the view.
 * @param {object} [viewOptions] Chosen files.
 * @returns {import('../../src/ui/PcbViewMarkup.mjs').PcbViewMarkup}
 */
const prepare = (
    documentModel,
    { side = 'top', hiddenLayers = [] } = {},
    viewOptions = {}
) =>
    PcbViewRenderer.prepare(
        documentModel,
        side,
        null,
        hiddenLayers,
        [],
        '',
        {},
        '',
        viewOptions
    )

/**
 * Lists the layers of a drawing.
 * @param {{ drawing: { markup: string } }} view Prepared view.
 * @returns {string[]} Layer ids.
 */
const drawnLayers = ({ drawing }) =>
    [
        ...drawing.markup.matchAll(
            /<g class="gerber-layer [^>]* data-layer-id="([^"]*)"/gu
        )
    ].map(([, layerId]) => layerId)

test('PcbViewRenderer omits Gerber file controls from the PCB toolbar', async () => {
    const html = PcbViewRenderer.render(await openPackage(), 'top')

    assert.doesNotMatch(html, /data-pcb-view-gerber-composite/)
    assert.doesNotMatch(html, /data-pcb-view-gerber-layer-select/)
    assert.match(html, /data-render-mode="composite"/)
})

test('PcbViewRenderer draws the chosen Gerber files alone', async () => {
    const documentModel = await openPackage()
    const layerId = (name) => FakeGerberPackage.layerId(documentModel, name)
    const [first] = EcadGerberFabrication.layers(documentModel)

    for (const [viewOptions, layerIds] of [
        [{ gerberLayerIds: [layerId('F_Mask')] }, [layerId('F_Mask')]],
        [{ gerberLayerId: layerId('B_Paste') }, [layerId('B_Paste')]],
        [
            {
                gerberLayerId: layerId('F_Cu'),
                gerberLayerIds: [layerId('PTH'), layerId('B_Cu')]
            },
            [layerId('B_Cu'), layerId('PTH')]
        ],
        [{ gerberLayerIds: ['unknown'] }, [first.id]]
    ]) {
        const view = prepare(
            documentModel,
            {},
            { gerberRenderMode: 'separated', ...viewOptions }
        )
        assert.deepEqual(drawnLayers(view), layerIds)
        assert.match(view.drawing.markup, /data-render-mode="separated"/)
    }
})

test('PcbViewRenderer draws a chosen Gerber file from both sides', async () => {
    const documentModel = await openPackage()
    const viewOptions = {
        gerberRenderMode: 'separated',
        gerberLayerId: FakeGerberPackage.layerId(documentModel, 'F_Cu')
    }

    for (const side of ['top', 'bottom']) {
        const { drawing } = prepare(documentModel, { side }, viewOptions)
        assert.match(drawing.markup, new RegExp(`data-render-side="${side}"`))
        assert.match(
            drawing.markup,
            new RegExp(`class="[^"]*\\bpcb-svg--${side}\\b`)
        )
        // Another state of the view does not draw the file again.
        assert.equal(
            prepare(
                documentModel,
                { side, hiddenLayers: ['made/board-F_Cu.gtl'] },
                viewOptions
            ).drawing,
            drawing
        )
    }
})

test('PcbViewRenderer hides Gerber layers without another drawing', async () => {
    const documentModel = await openPackage()
    const whole = prepare(documentModel)
    const rules = ({ styles }) =>
        styles.find(({ name }) => name === 'pcb-layer-visibility-style')
            ?.rules || ''
    assert.equal(rules(whole), '')

    const view = prepare(documentModel, {
        hiddenLayers: ['made/board-F_Cu.gtl', 'made/board-PTH.drl']
    })

    assert.equal(view.drawing, whole.drawing)
    for (const [name, isHidden] of [
        ['F_Cu', true],
        ['PTH', true],
        ['B_Cu', false]
    ]) {
        const layerId = FakeGerberPackage.layerId(documentModel, name)
        assert.ok(drawnLayers(view).includes(layerId), name)
        assert.equal(rules(view).includes(`'${layerId}'`), isHidden, name)
    }
})

test('PcbViewRenderer knows hidden Gerber layers by each of their names', async () => {
    const documentModel = await openPackage()
    const mask = FakeGerberPackage.layerId(documentModel, 'F_Mask')
    const others = EcadGerberFabrication.layers(documentModel).filter(
        ({ id }) => id !== mask
    )

    for (const name of [
        ({ id }) => id,
        ({ fileName }) => fileName,
        ({ fileName }) => fileName.replace('made/', ''),
        ({ role }) => role
    ]) {
        const view = prepare(documentModel, { hiddenLayers: others.map(name) })
        assert.deepEqual(drawnLayers(view), [mask])
    }
})
