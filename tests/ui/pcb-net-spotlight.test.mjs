import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbHoveredNetHighlighter } from '../../src/ui/PcbHoveredNetHighlighter.mjs'
import { PcbNetHighlightCssRenderer } from '../../src/ui/PcbNetHighlightCssRenderer.mjs'
import { PcbNetSpotlight } from '../../src/ui/PcbNetSpotlight.mjs'
import { PcbViewMount } from '../../src/ui/PcbViewMount.mjs'
import { FakeNetBoards } from '../helpers/FakeNetBoards.mjs'
import { FakeNetPage } from '../helpers/FakeNetPage.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const { NAMES, PLACES, rowOf } = FakeNetBoards
const AREA = { x: -9, y: -9, width: 27, height: 27 }

/**
 * Mounts a drawing.
 * @param {string} content Markup in the drawing.
 * @returns {any} Drawing.
 */
const mountDrawing = (content) => {
    const node = FakePage.mount()
    node.innerHTML = `<svg class="pcb-svg" viewBox="0 0 9 9">${content}</svg>`
    return node.querySelector('.pcb-svg')
}

/**
 * Lists the classes of elements.
 * @param {Iterable<any>} nodes Elements.
 * @returns {string[]}
 */
const classesOf = (nodes) =>
    [...nodes].map((node) => node.getAttribute('class'))

test('a selected net lies above the dimmed board on both sides', async () => {
    const page = await FakeNetPage.kicad()

    for (const side of ['top', 'bottom']) {
        page.turnTo(side)
        for (const name of ['/A_B', 'X']) {
            page.press(name)
            assert.deepEqual(classesOf(page.spotlight.children), [
                'pcb-net-spotlight__veil',
                'pcb-net-spotlight__glow',
                'pcb-net-spotlight__copper'
            ])
            for (const layer of [...page.spotlight.children].slice(1)) {
                assert.deepEqual(
                    classesOf(layer.querySelectorAll('.pcb-net-highlight')),
                    classesOf(page.lit),
                    `${side} ${name}`
                )
            }
            assert.equal(page.drawing.lastElementChild, page.spotlight)
        }
        page.press('X')
        assert.equal(page.spotlight, null, side)
    }
})

test('separate drills stay above the selected copper of pads and vias', () => {
    const svg = mountDrawing(
        '<rect class="pcb-pad" data-pcb-net-name="A"/>' +
            '<circle class="pcb-pad-drill" data-pcb-net-name="A"/>' +
            '<circle class="pcb-via" data-pcb-net-name="A"/>' +
            '<circle class="pcb-via-drill" data-pcb-net-name="A"/>' +
            '<circle class="pcb-pad-drill" data-pcb-net-name="B"/>'
    )
    PcbHoveredNetHighlighter.update(svg.parentNode, 'A', '')
    const copper = svg.querySelector('.pcb-net-spotlight__copper')
    assert.deepEqual(classesOf(copper.children), [
        'pcb-pad pcb-net-highlight',
        'pcb-pad-drill pcb-net-highlight',
        'pcb-via pcb-net-highlight',
        'pcb-via-drill pcb-net-highlight'
    ])
})

test('a net under the pointer only takes its color', async () => {
    const page = await FakeNetPage.kicad()
    const row = rowOf(NAMES.indexOf('X'))

    page.point('mousemove', PLACES.track, row)
    assert.ok(page.lit.length > 0)
    assert.equal(page.spotlight, null)

    // The color stays, so that only the layer above the board is new.
    page.point('click', PLACES.track, row)
    assert.ok(page.spotlight)
})

test('copies keep the groups that move, hide, and fade their shapes', () => {
    const svg = mountDrawing(
        '<g class="far" transform="scale(2)"><path class="a" id="one"/><path class="b"/></g>' +
            '<g class="via" id="two"><circle class="ring"/></g><g class="texts"/>'
    )
    const before = svg.innerHTML
    const shapes = ['.a', '.via', '.ring'].map((name) =>
        svg.querySelector(name)
    )

    PcbNetSpotlight.show(svg, shapes, AREA, null)
    const copper = svg.querySelector('.pcb-net-spotlight__copper')
    assert.equal(
        copper.innerHTML,
        '<g class="far" transform="scale(2)"><path class="a"></path></g>' +
            '<g class="via"><circle class="ring"></circle></g>'
    )
    const veil = svg.querySelector('.pcb-net-spotlight__veil')
    assert.deepEqual(
        Object.keys(AREA).map((name) => Number(veil.getAttribute(name))),
        Object.values(AREA)
    )

    PcbNetSpotlight.show(svg, [svg.querySelector('.b')], AREA, null)
    assert.equal(svg.querySelectorAll('.pcb-net-spotlight').length, 1)
    PcbNetSpotlight.show(svg, [], AREA, null)
    assert.equal(svg.innerHTML, before)
})

test('the marks of the state stay above a selected net', () => {
    const svg = mountDrawing(
        '<g class="board"><path class="a"/></g>' +
            '<g class="pcb-component-selection-marker"/><g class="pcb-measurement-overlay"/>'
    )

    PcbNetSpotlight.show(
        svg,
        [svg.querySelector('.a')],
        AREA,
        PcbViewMount.firstMark(svg)
    )
    assert.deepEqual(classesOf(svg.children), [
        'board',
        'pcb-net-spotlight',
        'pcb-component-selection-marker',
        'pcb-measurement-overlay'
    ])
    assert.equal(PcbViewMount.firstMark(mountDrawing('<g class="a"/>')), null)
})

test('a file keeps the selected net, but not its glow', () => {
    const svg = mountDrawing('<g class="board"><path class="a"/></g>')
    PcbNetSpotlight.show(svg, [svg.querySelector('.a')], AREA, null)
    const markup = PcbNetSpotlight.removeGlowFrom(svg.innerHTML)

    assert.equal(markup.match(/class="a"/g).length, 2)
    assert.match(markup, /class="pcb-net-spotlight__copper"/)
    assert.doesNotMatch(markup, /pcb-net-spotlight__glow/)
})

test('clicks reach the board below a selected net', () => {
    assert.match(
        PcbNetHighlightCssRenderer.render(),
        /\.pcb-net-spotlight \* \{ pointer-events: none !important; \}/
    )
})
