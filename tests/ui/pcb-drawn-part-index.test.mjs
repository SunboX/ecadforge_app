import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbDrawnPartIndex } from '../../src/ui/PcbDrawnPartIndex.mjs'

/**
 * Lists the ids of the shapes that belong to a part.
 * @param {string} content Content of the drawing.
 * @param {object} part Selected part.
 * @returns {string[]}
 */
const shapesOf = (content, part) =>
    new PcbDrawnPartIndex('<svg>' + content + '</svg>')
        .shapes({
            isShared: false,
            footprintId: '',
            componentIndex: null,
            ...part
        })
        .map(({ attributes }) => /\bid="([^"]*)"/.exec(attributes)[1])
        .sort()

test('PcbDrawnPartIndex finds the shapes of a part by its reference', () => {
    const drawing =
        '<path id="1" data-component="C1" d=""/>' +
        '<g data-component="C1"><rect id="2"/><g><circle id="3"/></g></g>' +
        '<path id="4" data-component="C10" d=""/>' +
        '<g data-component="C2"><line id="5"/></g>' +
        '<path id="6" d=""/><title data-component="C1">C1</title>'

    assert.deepEqual(shapesOf(drawing, { key: 'C1' }), ['1', '2', '3'])
    assert.deepEqual(shapesOf(drawing, { key: 'C2' }), ['5'])
    assert.deepEqual(shapesOf(drawing, { key: 'C3' }), [])
})

test('PcbDrawnPartIndex reads the reference out of footprint ids', () => {
    const drawing =
        '<path id="1" data-footprint-id="footprint:U1:0:7" d=""/>' +
        '<path id="2" data-footprint-id="footprint:U10:0:8" d=""/>' +
        '<path id="3" data-footprint-id="footprint:J1:A:0:9" d=""/>' +
        '<path id="4" data-footprint-id="U1" d=""/>'

    assert.deepEqual(shapesOf(drawing, { key: 'U1' }), ['1'])
    // References may contain colons themselves.
    assert.deepEqual(shapesOf(drawing, { key: 'J1:A' }), ['3'])
    assert.deepEqual(shapesOf(drawing, { key: 'J1' }), ['3'])
})

test('PcbDrawnPartIndex tells parts with one reference apart', () => {
    const drawing =
        '<path id="1" data-component="M" data-component-index="3" d=""/>' +
        '<path id="2" data-component="M" data-component-index="4" d=""/>' +
        '<path id="3" data-component="M" data-footprint-id="a &amp; b" d=""/>'
    const part = { key: 'M', isShared: true }

    assert.deepEqual(shapesOf(drawing, { ...part, componentIndex: 4 }), ['2'])
    assert.deepEqual(shapesOf(drawing, { ...part, footprintId: 'a & b' }), [
        '3'
    ])
    assert.deepEqual(
        shapesOf(drawing, {
            ...part,
            componentIndex: 3,
            footprintId: 'a & b'
        }),
        ['1', '3']
    )
    // Without an id of the native model, the reference has to do.
    assert.deepEqual(shapesOf(drawing, part), ['1', '2', '3'])
})

test('PcbDrawnPartIndex leaves texts and undrawn content out', () => {
    const drawing =
        '<defs><g data-component="R1"><path id="1" d=""/></g></defs>' +
        '<g data-component="R1"><clipPath><rect id="2"/></clipPath>' +
        '<mask><rect id="3"/></mask><path id="4" d=""/>' +
        '<g class="pcb-text"><path id="5" d=""/></g>' +
        '<path id="6" class="pcb-footprint-text pcb-line" d=""/>' +
        '<path id="7" data-primitive="text" d=""/>' +
        '<text class="pcb-label">R1</text></g>' +
        // Only what belongs to the part itself can be one of its texts.
        '<g class="pcb-text"><path id="8" data-component="R1" d=""/></g>'

    assert.deepEqual(shapesOf(drawing, { key: 'R1' }), ['4', '8'])
})

test('PcbDrawnPartIndex finds escaped references', () => {
    const drawing =
        '<path id="1" data-component="A&amp;B&lt;1&gt; &quot;x&quot;" d=""/>'

    assert.deepEqual(shapesOf(drawing, { key: 'A&B<1> "x"' }), ['1'])
    assert.deepEqual(shapesOf(drawing, { key: 'A&amp;B' }), [])
})

test('PcbDrawnPartIndex lists a shape with several marks once', () => {
    const drawing =
        '<g data-component="Q1" data-footprint-id="footprint:Q1:0:1">' +
        '<g data-component="Q1"><path id="2" data-component="Q1" d=""/></g>' +
        '<path id="1" d=""/></g>'

    assert.deepEqual(shapesOf(drawing, { key: 'Q1' }), ['1', '2'])
})
