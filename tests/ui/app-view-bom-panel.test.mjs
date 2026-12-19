import assert from 'node:assert/strict'
import test from 'node:test'
import { AppView } from '../../src/ui/AppView.mjs'

/**
 * Minimal classList implementation for AppView tests.
 */
class FakeClassList {
    #tokens = new Set()

    /**
     * Adds class tokens.
     * @param {...string} tokens
     * @returns {void}
     */
    add(...tokens) {
        tokens.forEach((token) => this.#tokens.add(token))
    }

    /**
     * Removes class tokens.
     * @param {...string} tokens
     * @returns {void}
     */
    remove(...tokens) {
        tokens.forEach((token) => this.#tokens.delete(token))
    }
}

/**
 * Minimal DOM node used by AppView.
 */
class FakeNode {
    #attributes = new Map()

    constructor() {
        this.classList = new FakeClassList()
        this.innerHTML = ''
        this.textContent = ''
    }

    /**
     * Stores one attribute value.
     * @param {string} name
     * @param {string} value
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
    }

    /**
     * Removes one attribute value.
     * @param {string} name
     * @returns {void}
     */
    removeAttribute(name) {
        this.#attributes.delete(name)
    }

    /**
     * Registers an ignored event listener.
     * @returns {void}
     */
    addEventListener() {}

    /**
     * Returns no child for generic nodes.
     * @returns {null}
     */
    querySelector() {
        return null
    }

    /**
     * Returns no children for generic nodes.
     * @returns {any[]}
     */
    querySelectorAll() {
        return []
    }
}

/**
 * Minimal document exposing AppView mount points.
 */
class FakeDocument {
    #nodes

    constructor() {
        this.body = new FakeNode()
        this.#nodes = new Map([
            ['#brandHomeLink', new FakeNode()],
            ['#fileInput', new FakeNode()],
            ['#folderInput', new FakeNode()],
            ['#dropZone', new FakeNode()],
            ['#statusMessage', new FakeNode()],
            ['#appVersion', new FakeNode()],
            ['#localeSelect', new FakeNode()],
            ['#summaryGrid', new FakeNode()],
            ['#viewerStage', new FakeNode()],
            ['#documentRail', new FakeNode()],
            ['#viewContent', new FakeNode()],
            ['#activeDocumentName', new FakeNode()],
            ['#viewTabs', new FakeNode()],
            ['#diagnosticsCount', new FakeNode()],
            ['#githubOpenForm', new FakeNode()],
            ['#githubUrlInput', new FakeNode()],
            ['#pcbStylerCta', new FakeNode()],
            ['#pcbStylerLink', new FakeNode()]
        ])
    }

    /**
     * Returns one mounted node.
     * @param {string} selector
     * @returns {FakeNode | null}
     */
    querySelector(selector) {
        return this.#nodes.get(selector) || null
    }
}

/**
 * Builds a minimal BOM snapshot for one source format.
 * @param {string} sourceFormat
 * @param {{ bom?: object[], selectedComponentKey?: string }} [options]
 * @returns {any}
 */
function createBomSnapshot(sourceFormat, options = {}) {
    const documentModel = {
        sourceFormat,
        kind: 'pcb',
        fileName: sourceFormat === 'kicad' ? 'demo.kicad_pcb' : 'demo.PcbDoc',
        diagnostics: [],
        summary: {
            bomRowCount: 1,
            componentCount: 1,
            layerCount: 2,
            outlineSegmentCount: 4,
            boardWidthMil: 1000,
            boardHeightMil: 500
        },
        pcb: {
            boardOutline: { widthMil: 1000, heightMil: 500 },
            components: [{ designator: 'U1' }]
        },
        bom: options.bom || [
            {
                designators: ['U1'],
                quantity: 1,
                value: 'Demo',
                pattern: 'Package:Demo',
                source: 'Device:U'
            }
        ]
    }

    return {
        activeView: 'bom',
        locale: 'en',
        parseStatus: 'ready',
        statusMessage: '',
        activeFileName: documentModel.fileName,
        documentModel,
        documents: [{ id: 'doc-1', documentModel }],
        activeDocumentId: 'doc-1',
        selectedPcbComponents: options.selectedComponentKey
            ? { 'doc-1': options.selectedComponentKey }
            : {}
    }
}

/**
 * Renders a BOM view and returns the content node markup.
 * @param {string} sourceFormat
 * @param {{ bom?: object[], selectedComponentKey?: string, translate?: (key: string) => string }} [options]
 * @returns {string}
 */
function renderBomMarkup(sourceFormat, options = {}) {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument, {
        translate: options.translate || null
    })

    view.render(createBomSnapshot(sourceFormat, options))

    return fakeDocument.querySelector('#viewContent').innerHTML
}

/**
 * Verifies KiCad BOM tables get the report panel needed for overflow styles.
 */
test('AppView wraps KiCad BOM tables in the report overflow panel', () => {
    const markup = renderBomMarkup('kicad')
    const panelMatches = markup.match(/class="bom-panel"/g) || []

    assert.match(
        markup,
        /^<div class="bom-panel"><div class="bom-panel__toolbar">/
    )
    assert.match(markup, /<table class="bom-table">/)
    assert.equal(panelMatches.length, 1)
})

/**
 * Verifies BOM renderers that already emit a report panel are not double-wrapped.
 */
test('AppView keeps existing BOM report panels as the outer panel', () => {
    const markup = renderBomMarkup('altium')
    const panelMatches = markup.match(/class="bom-panel"/g) || []

    assert.match(markup, /^<section class="bom-panel">/)
    assert.equal(panelMatches.length, 1)
})

/**
 * Verifies generated BOM table headings are translated by the app view.
 */
test('AppView translates BOM table headings', () => {
    const translations = {
        'bom.designators': 'Lokale Referenzen',
        'bom.quantity': 'Lokale Menge',
        'bom.value': 'Lokaler Wert',
        'bom.pattern': 'Lokales Muster',
        'bom.source': 'Lokale Quelle'
    }
    const translate = (key) => translations[key] || key
    const markup = renderBomMarkup('kicad', { translate })

    assert.match(
        markup,
        /<button[^>]*data-bom-sort="designators"[^>]*>Lokale Referenzen</
    )
    assert.match(
        markup,
        /<button[^>]*data-bom-sort="quantity"[^>]*>Lokale Menge</
    )
    assert.match(markup, /<button[^>]*data-bom-sort="value"[^>]*>Lokaler Wert</)
    assert.match(
        markup,
        /<button[^>]*data-bom-sort="pattern"[^>]*>Lokales Muster</
    )
    assert.match(
        markup,
        /<button[^>]*data-bom-sort="source"[^>]*>Lokale Quelle</
    )
    assert.doesNotMatch(markup, />Designators</)
    assert.doesNotMatch(markup, />Qty</)
})

/**
 * Verifies the BOM search field and sort hints use the app translations.
 */
test('AppView translates the BOM search field and sort hints', () => {
    const translations = {
        'bom.noMatches': 'Lokal keine Treffer',
        'bom.search': 'Lokale Suche',
        'bom.sortBy': 'Lokal sortieren: {column}',
        'bom.value': 'Lokaler Wert'
    }
    const translate = (key) => translations[key] || key
    const markup = renderBomMarkup('altium', { translate })

    assert.match(
        markup,
        /<input type="search" data-bom-filter placeholder="Lokale Suche" aria-label="Lokale Suche">/
    )
    assert.match(markup, /title="Lokal sortieren: Lokaler Wert"/)
    assert.match(
        markup,
        /<p class="bom-panel__no-matches" data-bom-no-matches hidden>Lokal keine Treffer<\/p>/
    )
})

/**
 * Verifies BOM rows are ordered by designator until another column is chosen.
 */
test('AppView sorts BOM rows by designator by default', () => {
    const markup = renderBomMarkup('kicad', {
        bom: [
            { designators: ['R10'], quantity: 1, value: '1k' },
            { designators: ['C2'], quantity: 1, value: '100n' },
            { designators: ['R2'], quantity: 1, value: '470' }
        ]
    })
    const order = [...markup.matchAll(/<tr[^>]*><td>([^<]+)<\/td>/g)].map(
        (match) => match[1]
    )

    assert.deepEqual(order, ['C2', 'R2', 'R10'])
    assert.match(
        markup,
        /<th scope="col" aria-sort="ascending"><button[^>]*data-bom-sort="designators"/
    )
    assert.equal((markup.match(/aria-sort=/g) || []).length, 1)
})

/**
 * Verifies each BOM row carries the lowercase text the search field filters by.
 */
test('AppView renders searchable text on every BOM row', () => {
    const markup = renderBomMarkup('kicad', {
        bom: [
            {
                designators: ['C1'],
                quantity: 1,
                value: '100n',
                pattern: 'Package:Demo',
                source: 'Device:C'
            }
        ]
    })
    const searchText = /data-bom-search="([^"]*)"/.exec(markup)?.[1] || ''

    for (const term of ['c1', '100n', 'package:demo', 'device:c']) {
        assert.ok(searchText.includes(term), 'expected ' + term)
    }
    assert.match(markup, /data-bom-count data-bom-total="1"/)
})

/**
 * Verifies selected component state highlights the matching BOM row only.
 */
test('AppView highlights the selected BOM row by exact designator', () => {
    const markup = renderBomMarkup('kicad', {
        selectedComponentKey: 'R10',
        bom: [
            {
                designators: ['R1', 'R10', 'R12'],
                quantity: 3,
                value: '470',
                pattern: 'SMT_R_0402',
                source: 'Device:R'
            },
            {
                designators: ['R11'],
                quantity: 1,
                value: '100k',
                pattern: 'SMT_R_0402',
                source: 'Device:R'
            }
        ]
    })

    assert.match(
        markup,
        /<tr class="bom-table__row--selected" data-bom-selected-component-key="R10"[^>]*>/
    )
    assert.equal(
        (markup.match(/class="bom-table__row--selected"/g) || []).length,
        1
    )
    assert.match(
        markup,
        /R1, <mark class="bom-table__selected-designator">R10<\/mark>, R12/
    )
    assert.doesNotMatch(
        markup,
        /<mark class="bom-table__selected-designator">R1<\/mark>/
    )
})

/**
 * Verifies semantic BOM fields are exposed as row attributes.
 */
test('AppView renders BOM semantic row metadata', () => {
    const markup = renderBomMarkup('circuitjson', {
        bom: [
            {
                designators: ['C1'],
                quantity: 1,
                value: '100n',
                pattern: 'simple_capacitor',
                source: 'CAP-100N',
                sourceFtype: 'simple_capacitor',
                componentType: 'capacitor',
                componentIcon: 'capacitor'
            }
        ]
    })

    assert.match(markup, /data-bom-component-type="capacitor"/)
    assert.match(markup, /data-bom-source-ftype="simple_capacitor"/)
    assert.match(markup, /data-bom-component-icon="capacitor"/)
})
