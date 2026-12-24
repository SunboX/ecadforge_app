import assert from 'node:assert/strict'
import test from 'node:test'
import { LateTexts } from '../../src/ui/LateTexts.mjs'
import { UiText } from '../../src/ui/UiText.mjs'

test('LateTexts fills every marked place with an escaped text', () => {
    const markup =
        `<button title="${LateTexts.mark('viewer.flipBoard')}">` +
        `${LateTexts.mark('viewer.flipBoard')}</button>` +
        `<i>${LateTexts.mark('tabs.pcb')}</i> viewer.flipBoard`

    assert.equal(
        LateTexts.fill(markup, (key) => key + ' "<&>"'),
        '<button title="viewer.flipBoard &quot;&lt;&amp;&gt;&quot;">' +
            'viewer.flipBoard &quot;&lt;&amp;&gt;&quot;</button>' +
            '<i>tabs.pcb &quot;&lt;&amp;&gt;&quot;</i> viewer.flipBoard'
    )
})

test('LateTexts leaves markup without marks as it is', () => {
    const markup = '<i title="a.b">c.d &amp; e</i>'

    assert.equal(
        LateTexts.fill(markup, () => 'text'),
        markup
    )
})

test('LateTexts falls back like any other text of the page', () => {
    assert.equal(
        LateTexts.fill(LateTexts.mark('tabs.pcb'), null),
        UiText.translate(null, 'tabs.pcb')
    )
})
