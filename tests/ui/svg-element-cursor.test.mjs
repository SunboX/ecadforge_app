import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SvgElementCursor } from '../../src/ui/SvgElementCursor.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const createDrawing = () =>
    FakePage.mount(
        '<svg class="pcb-svg"><g><path id="a"/><path id="b" style="opacity: 1"/></g></svg>'
    )

test('SvgElementCursor sets the cursor where the pointer is', () => {
    const svg = createDrawing()
    const [first, second] = svg.querySelectorAll('path')
    const cursor = new SvgElementCursor()
    const before = svg.outerHTML

    cursor.show(first, 'pointer')
    assert.equal(first.style.cursor, 'pointer')
    cursor.show(second, 'grabbing')
    assert.equal(first.hasAttribute('style'), false)
    assert.equal(second.getAttribute('style'), 'opacity: 1; cursor: grabbing')
    assert.equal(svg.hasAttribute('style'), false)

    cursor.clear()
    assert.equal(svg.outerHTML, before)
    cursor.clear()
    assert.equal(svg.outerHTML, before)
})

test('SvgElementCursor does not write a cursor that is set already', () => {
    const svg = createDrawing()
    const path = svg.querySelector('path')
    const cursor = new SvgElementCursor()
    cursor.show(path, 'pointer')
    svg.ownerDocument.changes = []

    cursor.show(path, 'pointer')

    assert.deepEqual(svg.ownerDocument.changes, [])
})

test('SvgElementCursor leaves the drawing itself and the page alone', () => {
    const svg = createDrawing()
    const cursor = new SvgElementCursor()
    const path = svg.querySelector('path')
    cursor.show(path, 'pointer')

    cursor.show(svg, 'pointer')
    assert.equal(path.hasAttribute('style'), false)
    assert.equal(svg.hasAttribute('style'), false)
    cursor.show(null, 'pointer')
    cursor.show(path, '')
    assert.equal(path.hasAttribute('style'), false)
})

test('Groups of a drawing keep a cursor of their own', async () => {
    const css = await readFile(
        new URL('../../src/styles/20-viewer.css', import.meta.url),
        'utf8'
    )

    // Otherwise a cursor on the drawing styles all of its elements anew.
    assert.match(
        css,
        /:where\(\.viewer-main :is\(\.pcb-svg, \.schematic-svg\) > \*\) \{\s*cursor: grab;\s*\}/
    )
})
