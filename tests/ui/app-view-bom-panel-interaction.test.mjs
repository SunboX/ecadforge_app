import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewBomPanelRenderer } from '../../src/ui/AppViewBomPanelRenderer.mjs'

/**
 * Minimal element parsed from BOM panel markup.
 */
class FakeElement {
    /** @type {Map<string, string>} */
    #attributes

    /** @type {FakeContentNode} */
    #owner

    /**
     * @param {FakeContentNode} owner Content node that owns the element.
     * @param {Map<string, string>} attributes Parsed attributes.
     * @param {string} textContent Parsed text content.
     */
    constructor(owner, attributes, textContent) {
        this.#owner = owner
        this.#attributes = attributes
        this.textContent = textContent
        this.value = ''
        this.hidden = attributes.has('hidden')
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.has(name) ? this.#attributes.get(name) : null
    }

    /**
     * @param {string} name Attribute name.
     * @param {boolean} force Whether the attribute is present afterwards.
     * @returns {void}
     */
    toggleAttribute(name, force) {
        if (name === 'hidden') this.hidden = force
    }

    /**
     * @param {string} selector Attribute selector.
     * @returns {boolean}
     */
    matches(selector) {
        const [, name, value] =
            /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(selector) || []
        if (!name || !this.#attributes.has(name)) return false
        return value === undefined || this.#attributes.get(name) === value
    }

    /**
     * @param {string} selector Attribute selector.
     * @returns {FakeElement | null}
     */
    closest(selector) {
        return this.matches(selector) ? this : null
    }

    /**
     * Marks this element as the focused element of its content node.
     * @returns {void}
     */
    focus() {
        this.#owner.focusedElement = this
    }
}

/**
 * Minimal viewer content node that parses the elements the BOM panel uses.
 */
class FakeContentNode {
    /** @type {Map<string, ((event: any) => void)[]>} */
    #listeners = new Map()

    /** @type {FakeElement[]} */
    #elements = []

    #markup = ''

    constructor() {
        this.focusedElement = null
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this.#markup
    }

    /**
     * Stores markup and parses every element that carries a BOM data attribute.
     * @param {string} markup Panel markup.
     */
    set innerHTML(markup) {
        this.#markup = String(markup)
        this.focusedElement = null
        this.#elements = [
            ...this.#markup.matchAll(/<\w+\b([^>]*\bdata-bom-[^>]*)>([^<]*)/g)
        ].map(([, attributeText, textContent]) => {
            const attributes = new Map(
                [...attributeText.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(
                    ([, name, value]) => [name, value ?? '']
                )
            )
            return new FakeElement(this, attributes, textContent)
        })
    }

    /**
     * @param {string} selector Attribute selector.
     * @returns {FakeElement[]}
     */
    querySelectorAll(selector) {
        return this.#elements.filter((element) => element.matches(selector))
    }

    /**
     * @param {string} selector Attribute selector.
     * @returns {FakeElement | null}
     */
    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Event listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, [
            ...(this.#listeners.get(type) || []),
            listener
        ])
    }

    /**
     * @param {string} type Event type.
     * @param {FakeElement | null} target Event target.
     * @returns {void}
     */
    dispatch(type, target) {
        ;(this.#listeners.get(type) || []).forEach((listener) =>
            listener({ type, target })
        )
    }

    /**
     * Returns the number of listeners bound for one event type.
     * @param {string} type Event type.
     * @returns {number}
     */
    listenerCount(type) {
        return (this.#listeners.get(type) || []).length
    }

    /**
     * Types a query into the search field.
     * @param {string} query Search query.
     * @returns {void}
     */
    type(query) {
        const input = this.querySelector('[data-bom-filter]')
        input.value = query
        this.dispatch('input', input)
    }

    /**
     * Clicks the header button of one column.
     * @param {string} column Column key.
     * @returns {void}
     */
    clickSort(column) {
        this.dispatch(
            'click',
            this.querySelector('[data-bom-sort="' + column + '"]')
        )
    }

    /**
     * Returns the first designator of every row that is not filtered out.
     * @returns {string[]}
     */
    visibleDesignators() {
        return this.querySelectorAll('[data-bom-search]')
            .filter((row) => !row.hidden)
            .map((row) => row.getAttribute('data-bom-search').split(' ')[0])
    }
}

/**
 * Builds a BOM snapshot with fake parts for one document.
 * @param {string} [documentId] Active document id.
 * @returns {any}
 */
function createSnapshot(documentId = 'doc-1') {
    return {
        activeView: 'bom',
        activeDocumentId: documentId,
        selectedPcbComponents: {},
        documentModel: {
            sourceFormat: 'kicad',
            kind: 'pcb',
            fileName: 'demo.kicad_pcb',
            pcb: { components: [] },
            bom: [
                {
                    designators: ['R10'],
                    quantity: 1,
                    value: '10k',
                    pattern: 'PKG_0603',
                    source: 'Lib:R'
                },
                {
                    designators: ['C1', 'C2'],
                    quantity: 2,
                    value: '100n',
                    pattern: 'PKG_0402',
                    source: 'Lib:C'
                },
                {
                    designators: ['R2'],
                    quantity: 1,
                    value: '470',
                    pattern: 'PKG_0402',
                    source: 'Lib:R'
                },
                {
                    designators: ['U1'],
                    quantity: 1,
                    value: 'MCU',
                    pattern: 'PKG_QFN',
                    source: 'Lib:U'
                }
            ]
        }
    }
}

/**
 * Renders the BOM panel into a fake content node.
 * @param {FakeContentNode} contentNode Fake content node.
 * @param {any} [snapshot] App state snapshot.
 * @returns {void}
 */
function renderPanel(contentNode, snapshot = createSnapshot()) {
    AppViewBomPanelRenderer.render(contentNode, snapshot, (key) => key)
}

test('BOM panel filters rows by every search term while typing', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)

    contentNode.type('0402 Lib:R')

    assert.deepEqual(contentNode.visibleDesignators(), ['r2'])
    assert.equal(
        contentNode.querySelector('[data-bom-count]').textContent,
        '1 / 4'
    )
    assert.equal(
        contentNode.querySelector('[data-bom-no-matches]').hidden,
        true
    )

    contentNode.type('')

    assert.deepEqual(contentNode.visibleDesignators(), [
        'c1',
        'r2',
        'r10',
        'u1'
    ])
    assert.equal(contentNode.querySelector('[data-bom-count]').textContent, '4')
})

test('BOM panel reports searches without matching rows', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)

    contentNode.type('no-such-part')

    assert.deepEqual(contentNode.visibleDesignators(), [])
    assert.equal(
        contentNode.querySelector('[data-bom-count]').textContent,
        '0 / 4'
    )
    assert.equal(
        contentNode.querySelector('[data-bom-no-matches]').hidden,
        false
    )
})

test('BOM panel sorts by the clicked column and flips on the second click', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)

    contentNode.clickSort('value')

    assert.deepEqual(contentNode.visibleDesignators(), [
        'r2',
        'r10',
        'c1',
        'u1'
    ])
    assert.match(
        contentNode.innerHTML,
        /<th scope="col" aria-sort="ascending"><button[^>]*data-bom-sort="value"[^>]*>[^<]*<svg[^>]*data-icon="arrow-up"/
    )
    assert.equal(
        contentNode.focusedElement?.getAttribute('data-bom-sort'),
        'value'
    )

    contentNode.clickSort('value')

    assert.deepEqual(contentNode.visibleDesignators(), [
        'r10',
        'r2',
        'c1',
        'u1'
    ])
    assert.match(
        contentNode.innerHTML,
        /<th scope="col" aria-sort="descending"><button[^>]*data-bom-sort="value"[^>]*>[^<]*<svg[^>]*data-icon="arrow-down"/
    )

    contentNode.clickSort('quantity')
    assert.match(
        contentNode.innerHTML,
        /data-bom-sort="quantity"[^>]*>[^<]*<svg[^>]*data-icon="arrow-up"/
    )
    assert.match(
        contentNode.innerHTML,
        /data-bom-sort="value"[^>]*>[^<]*<svg[^>]*data-icon="selector"/
    )

    assert.deepEqual(contentNode.visibleDesignators(), [
        'r2',
        'r10',
        'u1',
        'c1'
    ])
})

test('BOM panel keeps the search and sort order across re-renders', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)
    contentNode.clickSort('value')
    contentNode.type('lib:r')

    renderPanel(contentNode)

    assert.equal(contentNode.querySelector('[data-bom-filter]').value, 'lib:r')
    assert.deepEqual(contentNode.visibleDesignators(), ['r2', 'r10'])
    assert.equal(
        contentNode.querySelector('[data-bom-count]').textContent,
        '2 / 4'
    )
    assert.equal(contentNode.listenerCount('input'), 1)
    assert.equal(contentNode.listenerCount('click'), 1)
})

test('BOM panel keeps search and sort order separate per document', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)
    contentNode.clickSort('value')
    contentNode.type('lib:r')

    renderPanel(contentNode, createSnapshot('doc-2'))

    assert.equal(contentNode.querySelector('[data-bom-filter]').value, '')
    assert.deepEqual(contentNode.visibleDesignators(), [
        'c1',
        'r2',
        'r10',
        'u1'
    ])

    renderPanel(contentNode)

    assert.equal(contentNode.querySelector('[data-bom-filter]').value, 'lib:r')
    assert.deepEqual(contentNode.visibleDesignators(), ['r2', 'r10'])
})

test('BOM panel ignores clicks and input outside its controls', () => {
    const contentNode = new FakeContentNode()
    renderPanel(contentNode)
    const markup = contentNode.innerHTML

    contentNode.dispatch('click', null)
    contentNode.dispatch(
        'click',
        contentNode.querySelector('[data-bom-search]')
    )
    contentNode.dispatch('input', contentNode.querySelector('[data-bom-count]'))

    assert.equal(contentNode.innerHTML, markup)
    assert.deepEqual(contentNode.visibleDesignators(), [
        'c1',
        'r2',
        'r10',
        'u1'
    ])
})
