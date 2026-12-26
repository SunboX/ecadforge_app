import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbLayerVisibilityModel } from '../../src/core/PcbLayerVisibilityModel.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

/** Renders an inspector for a small board with one hidden layer. */
function renderInspector(activeSidebarTab) {
    return ViewerSidebarRenderer.render({
        activeSidebarTab,
        activeDocumentId: 'board',
        activeView: 'pcb',
        documentModel: {
            kind: 'pcb',
            pcb: {
                layers: [
                    { name: 'F.Cu' },
                    { name: 'B.Cu' },
                    { name: 'F.Mask' }
                ],
                components: [{ designator: 'C1', footprint: '0402' }],
                nets: [{ name: 'Ground', id: 1 }]
            }
        },
        hiddenPcbLayers: { board: ['B.Cu'] }
    })
}

test('layer headings count the full stack including hidden layers', () => {
    const html = renderInspector('layers')
    assert.match(html, /<h4>Copper<\/h4><span>\(2\)<\/span>/u)
    assert.match(
        html,
        /data-pcb-layer-key="B.Cu" data-pcb-layer-visible="false"/u
    )
    assert.match(html, /data-swatch-palette="surface"/u)
    assert.match(html, /data-swatch-palette="subsurface"/u)
    assert.match(html, /data-swatch-palette="footprint"/u)
})

test('custom layer colors can be distinguished from themed swatches', (t) => {
    // The toolkit normalizes basic PCB records to a key, a label and an ID.
    // Supply a richer interaction record at the renderer boundary.
    t.mock.method(PcbLayerVisibilityModel, 'resolveLayers', () => [
        { key: 'User.3', name: 'User.3', color: '#b04d73' }
    ])
    assert.match(
        renderInspector('layers'),
        /data-swatch-palette="custom" style="--sidebar-swatch: #b04d73"/u
    )
})

test('inspector search hints use the same specific labels as the accessible inputs', () => {
    for (const [tab, name] of [
        ['layers', 'Search layers'],
        ['components', 'Search footprints'],
        ['nets', 'Search nets']
    ]) {
        const html = renderInspector(tab)
        assert.ok(
            html.includes(
                'placeholder="' + name + '" aria-label="' + name + '"'
            ),
            tab
        )
    }
})
