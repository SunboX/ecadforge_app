import assert from 'node:assert/strict'
import test from 'node:test'

import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const LAYER_STYLE =
    /<style class="pcb-layer-visibility-style">([\s\S]*?)<\/style>/u

/**
 * Writes one made-up rule area around the place of the fake part.
 * @param {string} name Area name.
 * @param {string[]} layers KiCad layers.
 * @returns {string}
 */
function area(name, layers) {
    return `(zone (net 0) (net_name "") (layers ${layers.map((layer) => `"${layer}"`).join(' ')})
        (name "${name}") (hatch edge 0.5)
        (keepout (tracks not_allowed) (vias not_allowed) (pads allowed)
            (copperpour not_allowed) (footprints allowed))
        (polygon (pts (xy 50 50) (xy 70 50) (xy 70 70) (xy 50 70))))`
}

/**
 * Opens a made-up board with one part and three keepouts, one of them in the part.
 * @returns {Promise<object>} Document model.
 */
async function openBoard() {
    const [document] = await FakePartDocuments.open({
        'made/keepouts.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                x: 60,
                more: area('part', ['F.Cu'])
            }),
            area('both', ['F.Cu', 'B.Cu']),
            area('back', ['B.Cu'])
        ])
    })
    return document.documentModel
}

/**
 * Lists the class and name of the drawn keepouts.
 * @param {string} html Rendered board view.
 * @returns {string[]}
 */
function keepoutsOf(html) {
    return [
        ...html.matchAll(/<path[^>]*class="(pcb-keepout[^"]*)"[^>]*>/gu)
    ].map(
        ([tag, className]) =>
            /data-keepout-name="([^"]*)"/u.exec(tag)[1] +
            (className.includes('--opposite') ? ' (opposite)' : '')
    )
}

/**
 * Returns the rule that hides keepouts with their layers.
 * @param {object} documentModel Document model.
 * @param {string[]} hiddenLayers Hidden layer keys.
 * @returns {string}
 */
function hidingRule(documentModel, hiddenLayers) {
    const html = PcbViewRenderer.render(
        documentModel,
        'top',
        null,
        hiddenLayers
    )
    const css = (LAYER_STYLE.exec(html)?.[1] || '').replaceAll('&#39;', "'")
    return /\.pcb-svg \.pcb-keepout[^{]*/u.exec(css)?.[0].trim() || ''
}

test('the board view of KiCad files shows keepouts of both sides', async () => {
    const documentModel = await openBoard()

    assert.deepEqual(
        keepoutsOf(PcbViewRenderer.render(documentModel, 'top')).sort(),
        ['back (opposite)', 'both', 'part']
    )
    assert.deepEqual(
        keepoutsOf(PcbViewRenderer.render(documentModel, 'bottom')).sort(),
        ['back', 'both', 'part (opposite)']
    )
})

test('a keepout is hidden once all of its layers are hidden', async () => {
    const documentModel = await openBoard()
    const top = "[data-keepout-layers~='F.Cu']"
    const bottom = "[data-keepout-layers~='B.Cu']"

    assert.equal(hidingRule(documentModel, []), '')

    const topHidden = hidingRule(documentModel, ['F.Cu'])
    assert.ok(topHidden.includes(`:is(${top})`), topHidden)
    assert.ok(topHidden.split(':not(')[1].includes(bottom), topHidden)

    const bothHidden = hidingRule(documentModel, ['F.Cu', 'B.Cu'])
    assert.ok(bothHidden.includes(`:is(${top}, ${bottom})`), bothHidden)
    assert.equal(
        (bothHidden.split(':not(')[1] || '').includes(".Cu'"),
        false,
        bothHidden
    )
})

test('the object list dims and hides keepouts without touching copper', async () => {
    const html = PcbViewRenderer.render(
        await openBoard(),
        'top',
        null,
        [],
        ['keepouts']
    )

    assert.match(
        html,
        /\.pcb-svg \.pcb-keepout[^{}]* \{ opacity: 0 !important; \}/u
    )
    assert.doesNotMatch(html, /\.pcb-zone[^{}]* \{ opacity/u)
    assert.match(html, /data-pcb-view-setting="keepouts"/u)
})

test('a keepout neither takes clicks nor stands before the part below', async () => {
    const documentModel = await openBoard()
    const tag = /<path[^>]*class="pcb-keepout"[^>]*>/u.exec(
        PcbViewRenderer.render(documentModel, 'top')
    )[0]
    const hits = (x, y) =>
        EcadRendererService.hitTestPcb(documentModel, { x, y }, { side: 'top' })

    assert.match(tag, /pointer-events="none"/u)
    assert.doesNotMatch(tag, /data-(?:pcb-)?(?:component|footprint|net)/u)
    assert.deepEqual(hits(69, 69), [])
    assert.ok(hits(60, 60).length > 0)
    assert.equal(
        hits(60, 60).every((hit) => !/keepout/iu.test(hit.type)),
        true
    )
})
