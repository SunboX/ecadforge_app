import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbNetHighlightCssRenderer } from '../../src/ui/PcbNetHighlightCssRenderer.mjs'
import { SchematicNetHighlightRenderer } from '../../src/ui/SchematicNetHighlightRenderer.mjs'
import { SchematicSheetDrawing } from '../../src/ui/SchematicSheetDrawing.mjs'
import { SchematicViewMount } from '../../src/ui/SchematicViewMount.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const VEIL = '.schematic-net-highlight__veil'
const TRACE = '.schematic-net-highlight__trace'
const GLOW = '.schematic-net-highlight__glow'

/**
 * Draws a sheet that has two separate runs of one net and a second net.
 * @param {string} [group] Optional group around the wires.
 * @returns {SchematicSheetDrawing}
 */
function drawing(group = '') {
    const markup =
        '<svg class="schematic-svg" viewBox="-20 10 200 100">' +
        group +
        '<path d="M0 10L20 10"/>' +
        (group ? '</g>' : '') +
        '</svg>'
    const nets = ['A', 'B', 'A'].map((name, index) => ({
        name,
        segments: [{ x1: 0, y1: 10 + index, x2: 20, y2: 10 + index }]
    }))
    const model = { sourceFormat: 'kicad', schematic: { nets } }
    return new SchematicSheetDrawing(markup, {
        nets: SchematicNetHighlightRenderer.resolve(markup, model)
    })
}

test('one veil lies below every highlighted wire and follows the selection', () => {
    const sheet = drawing()
    const content = FakePage.mount()
    const mount = new SchematicViewMount(content)
    mount.replace(sheet.select('', 'A'))
    const svg = content.querySelector('.schematic-svg')
    const targets = svg.querySelector('.schematic-net-hit-targets')
    const veil = svg.querySelector(VEIL)
    assert.equal(svg.querySelectorAll(VEIL).length, 1)
    assert.equal(svg.querySelectorAll(TRACE).length, 2)
    assert.equal(veil.nextElementSibling, svg.querySelector(GLOW))
    assert.equal(
        veil.nextElementSibling.nextElementSibling,
        svg.querySelector(TRACE)
    )
    assert.equal(veil.getAttribute('x'), '-20')

    svg.setAttribute('viewBox', '0 10 25 15')
    for (const name of ['B', '', 'A', 'absent']) {
        assert.ok(mount.update(sheet.select('', name)))
        assert.equal(
            content.querySelector('.schematic-net-hit-targets'),
            targets
        )
        const selected = name === 'A' || name === 'B'
        assert.equal(svg.querySelectorAll(VEIL).length, selected ? 1 : 0)
        if (selected) {
            assert.equal(svg.querySelector(VEIL).getAttribute('width'), '200')
            assert.equal(
                svg
                    .querySelector('.schematic-net-highlight')
                    .getAttribute('data-schematic-net-name'),
                name
            )
        }
    }
})

test('the veil covers the original sheet inside a transformed drawing', () => {
    for (const group of ['schematic-scene', 'schematic-content']) {
        const sheet = drawing(
            `<g class="${group}" transform="translate(10 5) scale(2 5)">`
        )
        const svg = FakePage.mount(sheet.select('', 'B').toString())
        const veil = svg.querySelector(VEIL)
        assert.deepEqual(
            ['x', 'y', 'width', 'height'].map((key) =>
                Number(veil.getAttribute(key))
            ),
            [-15, 1, 100, 20]
        )
    }
})

test('both views fade only the background and draw a solid cyan net with a contrasting edge', async () => {
    const sheet = drawing().select('', 'A').toString()
    const board = PcbNetHighlightCssRenderer.render()
    for (const css of [board, sheet]) {
        assert.match(
            css,
            /__veil\s*\{[^}]*fill: var\(--canvas,[^}]*fill-opacity: var\(--net-veil-opacity, 0\.4\);[^}]*pointer-events: none;/
        )
        assert.match(
            css,
            /__glow[^{]*\{[^}]*stroke: var\(--net-highlight-edge, #0059ad\)/
        )
    }
    assert.match(
        board,
        /__copper \.pcb-net-highlight:not\(\.pcb-pad-drill, \.pcb-via-drill\) \{ stroke: #00dcff !important;/
    )
    assert.match(
        board,
        /__copper [^{]*\.pcb-pad__ring[^{]*\.pcb-via__pad[^{]*\{ fill: #00dcff !important;/
    )
    assert.match(
        sheet,
        /__trace \{[^}]*stroke: #00dcff;[^}]*vector-effect: non-scaling-stroke;/
    )
    const svg = FakePage.mount(sheet)
    assert.equal(svg.querySelector(TRACE).getAttribute('stroke-width'), '3')
    assert.equal(svg.querySelector(GLOW).getAttribute('stroke-width'), '6')

    const css = await readFile(
        new URL('../../src/styles/63-drawing.css', import.meta.url),
        'utf8'
    )
    assert.match(
        css,
        /\[data-theme='dark'\][^{]*\.pcb-svg, \.schematic-svg, \.scene-3d[^}]*--net-veil-opacity: 0\.58;/
    )
    assert.match(css, /--scene-3d-net-core: #00dcff;/)
    assert.match(css, /--scene-3d-net-veil: var\(--canvas\);/)
    assert.match(
        css,
        /--scene-3d-net-edge: var\(--net-highlight-edge, #0059ad\);/
    )
    assert.match(
        css,
        /--scene-3d-net-opacity: var\(--net-veil-opacity, 0\.4\);/
    )
})
