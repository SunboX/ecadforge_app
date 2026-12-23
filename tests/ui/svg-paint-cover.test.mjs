import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgPaintCover } from '../../src/ui/SvgPaintCover.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/**
 * Mounts a drawing and covers it.
 * @param {string} content Content of the drawing.
 * @param {string} [attributes] Attributes of the drawing.
 * @returns {any}
 */
const mountCovered = (content, attributes = 'viewBox="10 20 100 50"') => {
    const svg = FakePage.mount(
        '<svg class="pcb-svg" ' + attributes + '>' + content + '</svg>'
    )
    SvgPaintCover.addTo(svg)
    return svg
}

/**
 * Returns the class names of the groups that got a cover.
 * @param {any} svg Drawing.
 * @returns {string[]}
 */
const coveredGroups = (svg) =>
    svg
        .querySelectorAll('.' + SvgPaintCover.CLASS_NAME)
        .map((shape) => shape.parentNode.getAttribute('class'))

test('SvgPaintCover paints a shape first in every group with moved parts', () => {
    const svg = mountCovered(
        '<g class="masks"><path d="M0 0"/><g transform="translate(1 2)"></g></g>' +
            '<g class="copper">' +
            '<g class="lower"><circle r="1" transform="rotate(4)"/></g>' +
            '<g class="upper"><path d="M1 1"/></g>' +
            '</g>' +
            '<g class="lines"><path d="M2 2"/></g>'
    )

    assert.deepEqual(coveredGroups(svg), ['masks', 'lower'])
    for (const shape of svg.querySelectorAll('.' + SvgPaintCover.CLASS_NAME)) {
        assert.equal(shape.parentNode.firstChild, shape)
    }
})

test('SvgPaintCover covers the drawing and its surroundings unseen', () => {
    const svg = mountCovered('<g class="parts"><g transform="scale(2)"/></g>')
    const shape = svg.querySelector('.' + SvgPaintCover.CLASS_NAME)

    assert.deepEqual(
        ['x', 'y', 'width', 'height'].map((name) =>
            Number(shape.getAttribute(name))
        ),
        [-90, -30, 300, 150]
    )
    assert.equal(
        shape.getAttribute('style'),
        'fill:#000;fill-opacity:0;stroke:none;pointer-events:none'
    )
    assert.equal(shape.getAttribute('aria-hidden'), 'true')
    assert.equal(shape.namespaceURI, 'http://www.w3.org/2000/svg')
})

test('SvgPaintCover takes a moved group for a part of the drawing', () => {
    const svg = mountCovered(
        '<g class="parts"><g class="part" transform="translate(1 2)">' +
            '<path d="M0 0" transform="rotate(9)"/></g></g>'
    )

    assert.deepEqual(coveredGroups(svg), ['parts'])
})

test('SvgPaintCover leaves drawings without a view box alone', () => {
    const content = '<g class="parts"><g transform="scale(2)"/></g>'

    for (const attributes of ['', 'viewBox="1 2 3"', 'viewBox="a b c d"']) {
        assert.deepEqual(coveredGroups(mountCovered(content, attributes)), [])
    }
    assert.doesNotThrow(() => SvgPaintCover.addTo(null))
})
