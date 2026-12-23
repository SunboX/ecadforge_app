import assert from 'node:assert/strict'
import test from 'node:test'

import { RenderedFocusKeeper } from '../../src/ui/RenderedFocusKeeper.mjs'

/**
 * Minimal control that can take the focus of its page.
 */
class FakeControl {
    /**
     * @param {{ activeElement: any }} page Page the control belongs to.
     * @param {string} tagName Element name.
     * @param {string} attributeText Attribute markup.
     */
    constructor(page, tagName, attributeText) {
        this.ownerDocument = page
        this.tagName = tagName
        this.attributes = [
            ...attributeText.matchAll(/([\w-]+)(?:="([^"]*)")?/g)
        ].map(([, name, value]) => ({ name, value: value ?? '' }))
        this.focusOptions = null
        this.showsRing = false
        this.selectionStart = tagName === 'input' ? 0 : undefined
        this.selectionEnd = tagName === 'input' ? 0 : undefined
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | undefined}
     */
    get(name) {
        return this.attributes.find((attribute) => attribute.name === name)
            ?.value
    }

    /**
     * @param {string} selector CSS selector.
     * @returns {boolean}
     */
    matches(selector) {
        return selector === ':focus-visible' && this.showsRing
    }

    /**
     * @param {object} [options] Focus options.
     * @returns {void}
     */
    focus(options = {}) {
        this.focusOptions = options
        this.ownerDocument.activeElement = this
    }

    /**
     * @param {number} start Caret start.
     * @param {number} end Caret end.
     * @returns {void}
     */
    setSelectionRange(start, end) {
        this.selectionStart = start
        this.selectionEnd = end
    }
}

/**
 * Container that drops the focus to the page when its markup is replaced, as
 * browsers do.
 */
class FakeContainer {
    #controls = []

    constructor() {
        const body = {}
        this.ownerDocument = { body, activeElement: body }
    }

    /**
     * @param {string} markup Container markup.
     */
    set innerHTML(markup) {
        if (this.contains(this.ownerDocument.activeElement)) {
            this.ownerDocument.activeElement = this.ownerDocument.body
        }
        this.#controls = [...markup.matchAll(/<(\w+)([^>]*)>/g)].map(
            ([, tagName, attributeText]) =>
                new FakeControl(this.ownerDocument, tagName, attributeText)
        )
    }

    /**
     * @param {any} node Node candidate.
     * @returns {boolean}
     */
    contains(node) {
        return this.#controls.includes(node)
    }

    /**
     * @param {string} tagName Element name.
     * @returns {FakeControl[]}
     */
    querySelectorAll(tagName) {
        return this.#controls.filter((control) => control.tagName === tagName)
    }
}

/**
 * Renders a container twice while one of its controls has the focus.
 * @param {string} before First markup.
 * @param {string} tagName Element name of the focused control.
 * @param {number} index Position of the focused control.
 * @param {string} after Second markup.
 * @returns {{ container: FakeContainer, focused: any }}
 */
function renderAgain(before, tagName, index, after) {
    const container = new FakeContainer()
    container.innerHTML = before
    container.querySelectorAll(tagName)[index].focus()
    RenderedFocusKeeper.keep(container, () => {
        container.innerHTML = after
    })
    const { activeElement, body } = container.ownerDocument
    return { container, focused: activeElement === body ? null : activeElement }
}

/**
 * Verifies the focus follows a control to its new place.
 */
test('RenderedFocusKeeper finds the same control in new markup', () => {
    const { container, focused } = renderAgain(
        '<button data-part="R1" data-document="a"><button data-part="R2" data-document="a">',
        'button',
        1,
        '<button data-part="C1" data-document="a"><button data-part="R1" data-document="a"><button data-part="R2" data-document="a">'
    )

    assert.equal(focused.get('data-part'), 'R2')
    assert.equal(container.contains(focused), true)
})

/**
 * Verifies a control that states its next action is found after it was used,
 * and not mixed up with the same control of another row.
 */
test('RenderedFocusKeeper follows a control with a changed state', () => {
    const row = (layer, visible) =>
        '<button data-layer="' + layer + '" data-visible="' + visible + '">'
    const { focused } = renderAgain(
        row('top', 'true') + row('inner', 'true') + row('bottom', 'true'),
        'button',
        1,
        row('top', 'true') + row('inner', 'false') + row('bottom', 'true')
    )

    assert.equal(focused.get('data-layer'), 'inner')
})

/**
 * Verifies controls that take each other's place share the focus.
 */
test('RenderedFocusKeeper moves the focus between replacing controls', () => {
    const { focused } = renderAgain(
        '<button data-hide="true" data-focus-key="panel"><button data-tab="a">',
        'button',
        0,
        '<button data-show="true" data-focus-key="panel">'
    )

    assert.equal(focused.get('data-show'), 'true')
})

/**
 * Verifies no other control is focused when the old one is gone.
 */
test('RenderedFocusKeeper leaves the focus alone when a control is gone', () => {
    const gone = [
        ['<button data-tab="a">', '<button data-tab="b">'],
        ['<button data-tab="a">', '<button data-part="a">'],
        ['<button data-tab="a">', '<input data-tab="a">'],
        [
            '<button data-part="R1" data-document="a">',
            '<button data-part="C1" data-document="b">'
        ],
        ['<button data-tab="a">', '']
    ]

    for (const [before, after] of gone) {
        assert.equal(renderAgain(before, 'button', 0, after).focused, null)
    }
})

/**
 * Verifies the focus stays where rendering or the visitor has put it.
 */
test('RenderedFocusKeeper does not take the focus from another place', () => {
    const container = new FakeContainer()
    container.innerHTML = '<button data-tab="a"><button data-tab="b">'
    const [first] = container.querySelectorAll('button')
    first.focus()

    assert.equal(
        RenderedFocusKeeper.keep(container, () => 'kept'),
        'kept'
    )
    assert.equal(container.ownerDocument.activeElement, first)

    RenderedFocusKeeper.keep(container, () => {
        container.innerHTML = '<button data-tab="a"><button data-tab="b">'
        container.querySelectorAll('button')[1].focus()
    })
    assert.equal(container.ownerDocument.activeElement.get('data-tab'), 'b')

    const outside = {}
    container.ownerDocument.activeElement = outside
    RenderedFocusKeeper.keep(container, () => {
        container.innerHTML = '<button data-tab="a">'
    })
    assert.equal(container.ownerDocument.activeElement, outside)
})

/**
 * Verifies text fields keep their caret, the page its scroll position, and
 * only keyboard users see a focus ring.
 */
test('RenderedFocusKeeper keeps the caret and the kind of focus', () => {
    for (const showsRing of [true, false]) {
        const container = new FakeContainer()
        container.innerHTML = '<input data-filter="nets">'
        const [field] = container.querySelectorAll('input')
        field.focus()
        field.setSelectionRange(2, 5)
        field.showsRing = showsRing
        RenderedFocusKeeper.keep(container, () => {
            container.innerHTML = '<input data-filter="nets">'
        })

        const next = container.ownerDocument.activeElement
        assert.notEqual(next, field)
        assert.deepEqual([next.selectionStart, next.selectionEnd], [2, 5])
        assert.deepEqual(next.focusOptions, {
            preventScroll: true,
            focusVisible: showsRing
        })
    }
})

/**
 * Verifies containers without a page, as in other tests, are only rendered.
 */
test('RenderedFocusKeeper renders containers without a page', () => {
    for (const container of [null, undefined, {}]) {
        assert.equal(
            RenderedFocusKeeper.keep(container, () => 1),
            1
        )
    }
})
