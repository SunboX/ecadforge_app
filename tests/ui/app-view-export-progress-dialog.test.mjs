import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewExportProgressDialog } from '../../src/ui/AppViewExportProgressDialog.mjs'

/**
 * Minimal class list for dialog rendering tests.
 */
class FakeClassList {
    /** @type {Set<string>} */
    #tokens

    constructor() {
        this.#tokens = new Set()
    }

    /**
     * @param {...string} tokens Class tokens.
     * @returns {void}
     */
    add(...tokens) {
        tokens.forEach((token) => this.#tokens.add(token))
    }

    /**
     * @param {string} token Class token.
     * @returns {boolean}
     */
    contains(token) {
        return this.#tokens.has(token)
    }
}

/**
 * Minimal DOM node for progress dialog tests.
 */
class FakeNode {
    /** @type {Map<string, string>} */
    #attributes

    /** @type {Map<string, FakeNode>} */
    #childrenBySelector

    constructor() {
        this.#attributes = new Map()
        this.#childrenBySelector = new Map()
        this.children = []
        this.hidden = false
        this.classList = new FakeClassList()
        this.textContent = ''
        this.value = 0
        this.max = 0
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
    }

    /** Removes an attribute as a native indeterminate progress bar does. */
    removeAttribute(name) {
        this.#attributes.delete(name)
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * @param {FakeNode} child Child node.
     * @returns {FakeNode}
     */
    appendChild(child) {
        this.children.push(child)
        return child
    }

    /**
     * @returns {void}
     */
    remove() {
        this.removed = true
    }

    /**
     * @param {string} selector Child selector.
     * @param {FakeNode} child Child node.
     * @returns {void}
     */
    registerChild(selector, child) {
        this.#childrenBySelector.set(selector, child)
    }

    /**
     * @param {string} selector Child selector.
     * @returns {FakeNode | null}
     */
    querySelector(selector) {
        return this.#childrenBySelector.get(selector) || null
    }
}

/**
 * Minimal document for progress dialog tests.
 */
class FakeDocument {
    constructor() {
        this.body = new FakeNode()
    }

    /**
     * @param {string} _name Element name.
     * @returns {FakeNode}
     */
    createElement(_name) {
        return new FakeNode()
    }
}

test('AppViewExportProgressDialog renders and updates an accessible progressbar', () => {
    const documentRef = new FakeDocument()
    const dialog = new AppViewExportProgressDialog(documentRef)

    dialog.show({
        title: 'Exporting PCB assembly',
        message: 'Preparing PCB assembly export',
        value: 0
    })

    const node = documentRef.body.children[0]
    assert.equal(node.getAttribute('role'), 'dialog')
    assert.equal(node.getAttribute('aria-modal'), 'true')
    assert.equal(
        node.querySelector('[data-export-progress-title]').textContent,
        'Exporting PCB assembly'
    )
    assert.equal(
        node.querySelector('[data-export-progress-message]').textContent,
        'Preparing PCB assembly export'
    )
    assert.equal(node.querySelector('[data-export-progress-bar]').value, 0)

    dialog.update({
        message: 'Writing STEP assembly',
        value: 75
    })

    assert.equal(
        node.querySelector('[data-export-progress-message]').textContent,
        'Writing STEP assembly'
    )
    assert.equal(node.querySelector('[data-export-progress-bar]').value, 75)
    assert.equal(
        node
            .querySelector('[data-export-progress-bar]')
            .getAttribute('aria-valuenow'),
        '75'
    )

    dialog.hide()

    assert.equal(node.removed, true)
})

test('export progress reports each distinct displayed percentage and stops on hide', () => {
    const changes = []
    const documentRef = new FakeDocument()
    const dialog = new AppViewExportProgressDialog(documentRef, {
        onLoadingChange: (visible, fraction) =>
            changes.push([visible, fraction])
    })
    dialog.hide()
    dialog.show({ value: -4 })
    dialog.show({ value: 0 })
    dialog.update({ value: 74.6 })
    dialog.update({ value: 75, message: 'New stage' })
    const node = documentRef.body.children[0]
    assert.equal(node.querySelector('[data-export-progress-bar]').value, 75)
    assert.equal(
        node.querySelector('[data-export-progress-message]').textContent,
        'New stage'
    )
    dialog.update({ value: 104 })
    dialog.hide()
    dialog.hide()
    dialog.update({ value: 5 })
    dialog.hide()
    assert.deepEqual(changes, [
        [true, 0],
        [true, 0.75],
        [true, 1],
        [false, undefined],
        [true, 0.05],
        [false, undefined]
    ])
})

test('indeterminate export stages are distinct from a measured zero percent', () => {
    const changes = []
    const documentRef = new FakeDocument()
    const dialog = new AppViewExportProgressDialog(documentRef, {
        onLoadingChange: (visible, fraction) =>
            changes.push([visible, fraction])
    })
    dialog.show()
    dialog.update({ value: 0 })
    const bar = documentRef.body.children[0].querySelector(
        '[data-export-progress-bar]'
    )
    assert.equal(bar.getAttribute('aria-valuenow'), '0')
    dialog.update({ message: 'Preparing geometry' })
    dialog.update({ value: Number.NaN })
    assert.equal(bar.getAttribute('aria-valuenow'), null)
    dialog.hide()
    assert.deepEqual(changes, [
        [true, undefined],
        [true, 0],
        [true, undefined],
        [false, undefined]
    ])
})
