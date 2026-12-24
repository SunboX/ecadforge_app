import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgElementEditor } from '../../src/ui/SvgElementEditor.mjs'

test('SvgElementEditor adds an attribute to all elements that hold another', () => {
    const markup =
        '<svg><path data-net="A" d="M0 0"/><g class="x" data-net="B">' +
        '<path data-network="A"/></g><path d="M1 1"/><line data-net="A"/></svg>'

    assert.equal(
        SvgElementEditor.addAttribute(
            markup,
            'data-net',
            'data-name',
            (value) => value + value
        ),
        '<svg><path data-name="AA" data-net="A" d="M0 0"/>' +
            '<g data-name="BB" class="x" data-net="B">' +
            '<path data-network="A"/></g><path d="M1 1"/>' +
            '<line data-name="AA" data-net="A"/></svg>'
    )
})

test('SvgElementEditor leaves elements out that need nothing', () => {
    const markup =
        '<path data-net=""/><path data-name="own" data-net="A"/><path data-net="B"/>'

    assert.equal(
        SvgElementEditor.addAttribute(
            markup,
            'data-net',
            'data-name',
            () => ''
        ),
        markup
    )
    assert.equal(
        SvgElementEditor.addAttribute(
            markup,
            'data-net',
            'data-name',
            (value) => (value === 'B' ? 'b' : 'other')
        ),
        '<path data-net=""/><path data-name="own" data-net="A"/>' +
            '<path data-name="b" data-net="B"/>'
    )
})

test('SvgElementEditor takes values as they are', () => {
    for (const value of ['N$1', '$&', '$`', "$'", 'A &amp; &lt;B&gt;']) {
        assert.equal(
            SvgElementEditor.addAttribute(
                `<path data-net="${value}"/>`,
                'data-net',
                'data-name',
                (held) => held
            ),
            `<path data-name="${value}" data-net="${value}"/>`
        )
    }
})

test('SvgElementEditor reads escaped values', () => {
    assert.equal(SvgElementEditor.unescape('N$1'), 'N$1')
    assert.equal(
        SvgElementEditor.unescape('A &amp; &lt;B&gt; &quot;C&quot;'),
        'A & <B> "C"'
    )
    assert.equal(SvgElementEditor.unescape('D&#39;E'), "D'E")
    // An escaped ampersand does not start another escape.
    assert.equal(SvgElementEditor.unescape('&amp;lt;'), '&lt;')
    assert.equal(SvgElementEditor.unescape('&amp;#39;'), '&#39;')
})
