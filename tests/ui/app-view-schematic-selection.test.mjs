import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../../src/AppController.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { AppView } from '../../src/ui/AppView.mjs'
import { SchematicSelectionMarkerBoundsResolver } from '../../src/ui/SchematicSelectionMarkerBoundsResolver.mjs'

/**
 * Minimal event target for AppView wiring tests.
 */
class FakeEventTarget {
    /** @type {Map<string, Set<(event: any) => void>>} */
    #listeners = new Map()

    /**
     * Registers an event listener.
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) {
            this.#listeners.set(type, new Set())
        }
        this.#listeners.get(type)?.add(listener)
    }

    /**
     * Removes an event listener.
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    removeEventListener(type, listener) {
        this.#listeners.get(type)?.delete(listener)
    }

    /**
     * Dispatches a synthetic event.
     * @param {string} type Event type.
     * @param {Record<string, any>} [event] Event patch.
     * @returns {void}
     */
    dispatch(type, event = {}) {
        const payload = { type, currentTarget: this, target: this, ...event }
        ;[...(this.#listeners.get(type) || [])].forEach((listener) =>
            listener(payload)
        )
    }
}

/**
 * Minimal class list for AppView wiring tests.
 */
class FakeClassList {
    /** @type {Set<string>} */
    #tokens = new Set()

    /**
     * Adds class tokens.
     * @param {...string} tokens Class tokens.
     * @returns {void}
     */
    add(...tokens) {
        tokens.forEach((token) => this.#tokens.add(token))
    }

    /**
     * Removes class tokens.
     * @param {...string} tokens Class tokens.
     * @returns {void}
     */
    remove(...tokens) {
        tokens.forEach((token) => this.#tokens.delete(token))
    }

    /**
     * Returns whether a class token exists.
     * @param {string} token Class token.
     * @returns {boolean}
     */
    contains(token) {
        return this.#tokens.has(token)
    }
}

/**
 * Minimal DOM node for AppView render tests.
 */
class FakeNode extends FakeEventTarget {
    /** @type {Map<string, string>} */
    #attributes = new Map()

    constructor() {
        super()
        this._innerHTML = ''
        this.textContent = ''
        this.value = ''
        this.hidden = false
        this.classList = new FakeClassList()
    }

    /**
     * Stores an attribute value.
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
        if (name === 'hidden') this.hidden = true
    }

    /** @param {string} name Attribute name. @returns {boolean} Whether present. */
    hasAttribute(name) {
        return this.#attributes.has(name)
    }

    /**
     * Reads an attribute value.
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * Removes an attribute value.
     * @param {string} name Attribute name.
     * @returns {void}
     */
    removeAttribute(name) {
        this.#attributes.delete(name)
        if (name === 'hidden') this.hidden = false
    }

    /**
     * Returns no descendant matches for this focused test.
     * @param {string} _selector Selector.
     * @returns {null}
     */
    querySelector(_selector) {
        return null
    }

    /**
     * Returns no descendant matches for this focused test.
     * @param {string} _selector Selector.
     * @returns {any[]}
     */
    querySelectorAll(_selector) {
        return []
    }
}

/**
 * Minimal schematic SVG node.
 */
class FakeSvgElement extends FakeNode {
    /**
     * @param {string} viewBox SVG viewBox.
     */
    constructor(viewBox) {
        super()
        this.setAttribute('viewBox', viewBox)
    }

    /**
     * Returns a stable SVG client box.
     * @returns {{ left: number, top: number, width: number, height: number }}
     */
    getBoundingClientRect() {
        return { left: 0, top: 0, width: 320, height: 240 }
    }
}

/**
 * Minimal target inside a selected schematic component.
 */
class FakeSchematicComponentTarget extends FakeNode {
    /**
     * @param {string} componentKey Selected component key.
     */
    constructor(componentKey) {
        super()
        this.setAttribute('data-schematic-component-key', componentKey)
    }

    /**
     * Returns this target for schematic component lookups.
     * @param {string} selector CSS selector.
     * @returns {FakeSchematicComponentTarget | null}
     */
    closest(selector) {
        return selector === '[data-schematic-component-key]' ? this : null
    }
}

/**
 * Minimal target inside a selected schematic net.
 */
class FakeSchematicNetTarget extends FakeNode {
    /**
     * @param {string} netName Selected net name.
     */
    constructor(netName) {
        super()
        this.setAttribute('data-schematic-net-name', netName)
    }

    /**
     * Returns this target for schematic net lookups.
     * @param {string} selector CSS selector.
     * @returns {FakeSchematicNetTarget | null}
     */
    closest(selector) {
        return selector === '[data-schematic-net-name]' ? this : null
    }
}

/**
 * Minimal content node that exposes rendered schematic SVGs.
 */
class FakeContentNode extends FakeNode {
    /** @type {FakeSvgElement | null} */
    #schematicSvg = null

    /**
     * Stores rendered markup and extracts the schematic SVG node.
     * @param {string} value Rendered markup.
     */
    set innerHTML(value) {
        this._innerHTML = String(value)
        const match = this._innerHTML.match(
            /<svg\b(?=[^>]*\bclass="[^"]*\bschematic-svg\b[^"]*")(?=[^>]*\bviewBox="([^"]+)")[^>]*>/
        )
        this.#schematicSvg = match ? new FakeSvgElement(match[1]) : null
    }

    /**
     * Returns rendered markup.
     * @returns {string}
     */
    get innerHTML() {
        return this._innerHTML || ''
    }

    /**
     * Returns the rendered schematic SVG.
     * @param {string} selector Selector.
     * @returns {FakeSvgElement | null}
     */
    querySelector(selector) {
        return selector === '.schematic-svg' ? this.#schematicSvg : null
    }
}

/**
 * Minimal document that exposes the AppView mount nodes.
 */
class FakeDocument extends FakeEventTarget {
    /** @type {Map<string, FakeNode>} */
    #nodes

    constructor() {
        super()
        this.body = new FakeNode()
        this.documentElement = new FakeNode()
        this.defaultView = { localStorage: null }
        this.#nodes = new Map(
            [
                '#fileInput',
                '#folderInput',
                '#dropZone',
                '#statusMessage',
                '#appVersion',
                '#localeSelect',
                '#viewerStage',
                '#documentRail',
                ['#viewContent', new FakeContentNode()],
                '#viewTabs',
                '#parentSheetButton',
                '#githubOpenForm',
                '#githubUrlInput',
                '#pcbStylerCta',
                '#pcbStylerDismiss',
                '#pcbStylerNotice'
            ].map((entry) =>
                Array.isArray(entry) ? entry : [entry, new FakeNode()]
            )
        )
    }

    /**
     * Returns one mounted fake node.
     * @param {string} selector Selector.
     * @returns {FakeNode | null}
     */
    querySelector(selector) {
        return this.#nodes.get(selector) || null
    }
}

/**
 * Builds a schematic snapshot with selectable symbols.
 * @returns {object}
 */
function createSnapshot() {
    const documentModel = {
        sourceFormat: 'kicad',
        kind: 'schematic',
        fileName: 'symbol-selection-fake.kicad_sch',
        summary: { title: 'Symbol selection fake' },
        schematic: {
            sheet: { width: 80, height: 60 },
            components: [
                { ownerIndex: 'owner-u1', designator: 'U1' },
                { ownerIndex: 'owner-u2', designator: 'U2' }
            ],
            rectangles: [
                { ownerIndex: 'owner-u1', x: 20, y: 20, width: 12, height: 10 },
                {
                    ownerIndex: 'owner-u2',
                    x: 1220,
                    y: 20,
                    width: 12,
                    height: 10
                }
            ],
            texts: [
                { ownerIndex: 'owner-u1', x: 20, y: 18, value: 'U1' },
                { ownerIndex: 'owner-u2', x: 1220, y: 18, value: 'U2' }
            ],
            pins: [],
            lines: [],
            nets: [
                {
                    name: 'SENSE_A',
                    segments: [{ x1: 8, y1: 24, x2: 20, y2: 24 }]
                }
            ]
        },
        bom: []
    }
    return {
        activeView: 'schematic',
        activeSidebarTab: 'components',
        locale: 'en',
        parseStatus: 'ready',
        statusMessage: 'Ready.',
        activeFileName: documentModel.fileName,
        documents: [{ id: 'doc-1', documentModel }],
        activeDocumentId: 'doc-1',
        selectedPcbComponents: { 'doc-1': 'U1' },
        selectedNets: {},
        documentModel
    }
}

/**
 * Drags a schematic SVG and dispatches the browser click that can follow release.
 * @param {FakeSvgElement} svg Rendered schematic SVG.
 * @param {FakeNode} target Synthetic click target.
 * @returns {void}
 */
function dragSchematicAndClick(svg, target) {
    svg.dispatch('mousedown', {
        target,
        button: 0,
        clientX: 120,
        clientY: 80,
        preventDefault() {}
    })
    svg.dispatch('mousemove', {
        target,
        buttons: 1,
        clientX: 160,
        clientY: 96,
        preventDefault() {}
    })
    svg.dispatch('mouseup', {
        target,
        button: 0,
        clientX: 160,
        clientY: 96
    })
    svg.dispatch('click', {
        target,
        clientX: 160,
        clientY: 96
    })
}

/**
 * Verifies schematic selection state reaches the schematic renderer.
 */
test('AppView highlights the selected schematic symbol', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)

    view.render(createSnapshot())

    const html = fakeDocument.querySelector('#viewContent').innerHTML
    assert.match(html, /class="schematic-component-highlight-style"/)
    assert.match(html, /data-schematic-component-key="U1"/)
})

/**
 * Verifies selected schematic net state reaches the schematic renderer.
 */
test('AppView highlights the selected schematic net', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)

    view.render({
        ...createSnapshot(),
        selectedPcbComponents: {},
        selectedNets: { 'doc-1': 'SENSE_A' }
    })

    const html = fakeDocument.querySelector('#viewContent').innerHTML
    assert.match(html, /class="schematic-net-highlight-style"/)
    assert.match(html, /data-schematic-net-name="SENSE_A"/)
})

/**
 * Verifies schematic component clicks emit the clicked component key.
 */
test('AppView emits schematic component clicks from the rendered svg', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindPcbComponentSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
        .dispatch('click', {
            target: new FakeSchematicComponentTarget('U1')
        })

    assert.deepEqual(received, [
        {
            documentId: 'doc-1',
            componentKey: 'U1',
            source: 'schematic'
        }
    ])
})

/**
 * Verifies schematic drag panning that starts on a symbol does not select it.
 */
test('AppView ignores schematic component clicks after a drag pan', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindPcbComponentSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    const svg = fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
    const initialViewBox = svg.getAttribute('viewBox')
    dragSchematicAndClick(svg, new FakeSchematicComponentTarget('U1'))

    assert.notEqual(svg.getAttribute('viewBox'), initialViewBox)
    assert.deepEqual(received, [])
})

/**
 * Verifies mobile touch taps emit the same schematic component selection as
 * desktop clicks, even when no synthetic click event follows the touch.
 */
test('AppView emits schematic component touch taps from the rendered svg', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []
    const target = new FakeSchematicComponentTarget('U1')

    view.bindPcbComponentSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    const svg = fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
    svg.dispatch('touchstart', {
        target,
        touches: [{ clientX: 120, clientY: 80 }],
        changedTouches: [{ clientX: 120, clientY: 80 }],
        preventDefault() {}
    })
    svg.dispatch('touchend', {
        target,
        touches: [],
        changedTouches: [{ clientX: 120, clientY: 80 }]
    })

    assert.deepEqual(received, [
        {
            documentId: 'doc-1',
            componentKey: 'U1',
            source: 'schematic'
        }
    ])
})

/**
 * Verifies schematic net clicks emit the clicked net name.
 */
test('AppView emits schematic net clicks from the rendered svg', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindPcbNetSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
        .dispatch('click', {
            target: new FakeSchematicNetTarget('SENSE_A')
        })

    assert.deepEqual(received, [
        {
            documentId: 'doc-1',
            netName: 'SENSE_A',
            source: 'schematic'
        }
    ])
})

/**
 * Verifies schematic drag panning that starts on a net does not select it.
 */
test('AppView ignores schematic net clicks after a drag pan', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindPcbNetSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    const svg = fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
    const initialViewBox = svg.getAttribute('viewBox')
    dragSchematicAndClick(svg, new FakeSchematicNetTarget('SENSE_A'))

    assert.notEqual(svg.getAttribute('viewBox'), initialViewBox)
    assert.deepEqual(received, [])
})

/**
 * Verifies schematic background clicks clear the current component selection.
 */
test('AppView emits empty schematic selection from schematic background clicks', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindPcbComponentSelectionChange((change) => {
        received.push(change)
    })
    view.render(createSnapshot())

    fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
        .dispatch('click')

    assert.deepEqual(received, [
        {
            documentId: 'doc-1',
            componentKey: '',
            source: 'schematic'
        }
    ])
})

/**
 * Verifies schematic pan and zoom survive state-driven rerenders.
 */
test('AppView preserves schematic viewport across selection rerenders', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const snapshot = createSnapshot()

    view.render(snapshot)

    const contentNode = fakeDocument.querySelector('#viewContent')
    const initialSvg = contentNode.querySelector('.schematic-svg')
    const initialViewBox = initialSvg.getAttribute('viewBox')

    initialSvg.dispatch('wheel', {
        deltaY: -100,
        clientX: 160,
        clientY: 120,
        preventDefault() {}
    })
    initialSvg.dispatch('mousedown', {
        button: 0,
        clientX: 160,
        clientY: 120,
        preventDefault() {}
    })
    initialSvg.dispatch('mousemove', {
        buttons: 1,
        clientX: 176,
        clientY: 132,
        preventDefault() {}
    })
    initialSvg.dispatch('mouseup', { button: 0 })

    const movedViewBox = initialSvg.getAttribute('viewBox')
    assert.notEqual(movedViewBox, initialViewBox)

    view.render({
        ...snapshot,
        selectedPcbComponents: { 'doc-1': '' }
    })

    assert.equal(
        contentNode.querySelector('.schematic-svg').getAttribute('viewBox'),
        movedViewBox
    )
})

/**
 * Verifies selecting an off-screen schematic symbol moves the schematic
 * viewport to the selected marker.
 */
test('AppView moves off-screen selected schematic symbols into view', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const snapshot = createSnapshot()

    view.render(snapshot)

    const contentNode = fakeDocument.querySelector('#viewContent')
    const u1ViewBox = contentNode
        .querySelector('.schematic-svg')
        .getAttribute('viewBox')

    view.render({
        ...snapshot,
        selectedPcbComponents: { 'doc-1': 'U2' }
    })

    const u2ViewBox = contentNode
        .querySelector('.schematic-svg')
        .getAttribute('viewBox')
    const [u2ViewBoxX] = String(u2ViewBox)
        .split(/\s+/)
        .map((value) => Number(value))

    assert.notEqual(u2ViewBox, u1ViewBox)
    assert.ok(u2ViewBoxX > 700)
})

/**
 * Verifies first schematic mount with an existing selection focuses close
 * enough for the selected symbol to be visible.
 */
test('AppView focuses selected schematic symbols on first mount', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const snapshot = createSnapshot()

    view.render({
        ...snapshot,
        selectedPcbComponents: { 'doc-1': 'U2' }
    })

    const html = fakeDocument.querySelector('#viewContent').innerHTML
    const [viewBoxX, viewBoxY, viewBoxWidth, viewBoxHeight] = fakeDocument
        .querySelector('#viewContent')
        .querySelector('.schematic-svg')
        .getAttribute('viewBox')
        .split(/\s+/)
        .map((value) => Number(value))
    const bounds = SchematicSelectionMarkerBoundsResolver.resolve(html, 'U2')

    assert.ok(bounds.x >= viewBoxX)
    assert.ok(bounds.y >= viewBoxY)
    assert.ok(bounds.x + bounds.width <= viewBoxX + viewBoxWidth)
    assert.ok(bounds.y + bounds.height <= viewBoxY + viewBoxHeight)
})

/**
 * Make a KiCad hierarchy with a repeated sheet name and two different drawings
 * sharing a basename. The project occupies a subdirectory, like a ZIP entry.
 * @returns {Promise<object>} Initial viewer state with an old selection URL.
 */
async function sheetSnapshot() {
    const source = (file) => `(kicad_sch (version 20260306) (generator "fake")
        (uuid "00000000-0000-0000-0000-000000000001") (paper "A4")
        (lib_symbols)
        (sheet (at 20 30) (size 45 14)
            (property "Sheetname" "Part") (property "Sheetfile" "${file}")))`
    const { documents } = await EcadParserService.parseEntries(
        [
            ['fake/top.kicad_pro', '{}'],
            ['fake/top.kicad_sch', source('out/leaf.kicad_sch')],
            ['fake/leaf.kicad_sch', source('missing.kicad_sch')],
            ['fake/out/leaf.kicad_sch', source('${KIPRJMOD}/leaf.kicad_sch')]
        ].map(([name, text]) => ({
            name,
            buffer: new TextEncoder().encode(text).buffer
        })),
        { worker: false }
    )
    const entries = documents.map((documentModel) => ({
        id: documentModel.source.fileName,
        opening: 2,
        documentModel
    }))
    const parent = entries.find(({ id }) => id === 'fake/top.kicad_sch')
    const child = entries.find(({ id }) => id === 'fake/out/leaf.kicad_sch')
    return {
        ...createSnapshot(),
        activeFileName: parent.id,
        activeDocumentId: parent.id,
        documentModel: parent.documentModel,
        documents: [{ ...child, id: 'previous', opening: 1 }, ...entries],
        selectedPcbComponents: { [parent.id]: 'Part' }
    }
}

/**
 * Read the actual link from the hit area. Both the margin and the full
 * rectangle must point to the same file.
 * @param {FakeNode} content Drawing panel.
 * @returns {FakeSchematicComponentTarget} Link target.
 */
function sheetTarget(content) {
    const links = [
        ...content.innerHTML.matchAll(
            /<g class="schematic-symbol-hit-target" data-schematic-component-key="([^"]*)" data-schematic-sheet-file="([^"]*)"/gu
        )
    ]
    assert.equal(links.length, 2)
    assert.equal(links[0][2], links[1][2])
    const target = new FakeSchematicComponentTarget(links[0][1])
    target.setAttribute('data-schematic-sheet-file', links[0][2])
    return target
}

test('one click opens the linked KiCad document and updates the address, even on an already highlighted box', async (t) => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const state = new AppState(await sheetSnapshot())
    const controller = new AppController({ state, view })
    const location = {
        href: 'https://example.test/?view=schematic&document=fake%2Ftop.kicad_sch&component=Part'
    }
    const original = {
        history: globalThis.history,
        location: globalThis.location
    }
    globalThis.location = location
    globalThis.history = {
        replaceState: (_state, _title, url) => {
            location.href = url
        }
    }
    t.after(() => {
        controller.dispose()
        for (const [name, value] of Object.entries(original)) {
            if (value === undefined) delete globalThis[name]
            else globalThis[name] = value
        }
    })
    await controller.init()
    const content = fakeDocument.querySelector('#viewContent')
    assert.equal(state.getSnapshot().activeFileName, 'fake/top.kicad_sch')
    assert.match(
        content.innerHTML,
        /class="schematic-symbol-highlight"[^>]+data-schematic-sheet-file="out\/leaf.kicad_sch"/u
    )
    for (const path of ['fake/out/leaf.kicad_sch', 'fake/leaf.kicad_sch']) {
        content
            .querySelector('.schematic-svg')
            .dispatch('click', { target: sheetTarget(content) })
        assert.equal(state.getSnapshot().activeFileName, path)
        assert.equal(state.getSnapshot().activeDocumentId, path)
        assert.equal(state.getSnapshot().activeView, 'schematic')
        const params = new URL(location.href, 'https://example.test')
            .searchParams
        assert.equal(params.get('document'), path)
        assert.equal(params.has('component'), false)
    }

    const rail = fakeDocument.querySelector('#documentRail')
    const clickRow = (attribute, value) => {
        const button = new FakeNode()
        button.setAttribute(attribute, value)
        button.closest = (selector) =>
            selector === '[' + attribute + ']' ? button : null
        rail.dispatch('click', { target: button })
    }
    clickRow('data-sidebar-tab', 'project')
    assert.match(
        rail.innerHTML,
        /data-document-id="fake\/leaf.kicad_sch" aria-pressed="true"/u
    )
    clickRow('data-document-id', 'fake/top.kicad_sch')
    assert.equal(state.getSnapshot().activeFileName, 'fake/top.kicad_sch')
    assert.match(
        rail.innerHTML,
        /data-document-id="fake\/top.kicad_sch" aria-pressed="true"/u
    )
    const params = new URL(location.href, 'https://example.test').searchParams
    assert.equal(params.get('document'), 'fake/top.kicad_sch')
    assert.equal(params.get('component'), 'Part')
})

test('KiCad sheet taps open the linked file, drags and missing links never select components or nets', async () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const snapshot = await sheetSnapshot()
    const received = []
    const errors = []
    view.setStatus = (message) => errors.push(message)
    view.bindDocumentSelection((id) => received.push(id))
    view.bindPcbComponentSelectionChange((change) => received.push(change))
    view.bindPcbNetSelectionChange((change) => received.push(change))
    view.render(snapshot)
    const content = fakeDocument.querySelector('#viewContent')
    const svg = content.querySelector('.schematic-svg')
    const target = sheetTarget(content)
    dragSchematicAndClick(svg, target)
    const point = { clientX: 120, clientY: 80 }
    const moved = { clientX: 180, clientY: 80 }
    for (const end of [moved, point]) {
        svg.dispatch('touchstart', {
            target,
            touches: [point],
            preventDefault() {}
        })
        if (end === moved) {
            svg.dispatch('touchmove', {
                target,
                touches: [end],
                preventDefault() {}
            })
        }
        svg.dispatch('touchend', { target, touches: [], changedTouches: [end] })
        if (end === moved) assert.deepEqual(received, [])
    }
    assert.deepEqual(received, ['fake/out/leaf.kicad_sch'])
    // The other opening and the other directory both still have a leaf.
    view.render({
        ...snapshot,
        documents: snapshot.documents.filter(
            ({ id }) => id !== 'fake/out/leaf.kicad_sch'
        )
    })
    content.querySelector('.schematic-svg').dispatch('click', { target })
    assert.deepEqual(received, ['fake/out/leaf.kicad_sch'])
    assert.match(errors[0], /out\/leaf.kicad_sch/u)
})

test('Back follows the selected occurrence to its parent, including from a deep link with the tree hidden', async (t) => {
    const snapshot = await sheetSnapshot()
    const root = 'fake/top.kicad_sch'
    const secondRoot = 'fake/second.kicad_sch'
    const child = 'fake/out/leaf.kicad_sch'
    const leaf = 'fake/leaf.kicad_sch'
    const source = `(kicad_sch (version 20260306) (generator "fake")
        (uuid "00000000-0000-0000-0000-000000000002") (paper "A4")
        (lib_symbols)
        (sheet (at 20 30) (size 45 14)
            (property "Sheetname" "Part") (property "Sheetfile" "out/leaf.kicad_sch")))`
    const { documents } = await EcadParserService.parseEntries(
        [{ name: secondRoot, buffer: new TextEncoder().encode(source).buffer }],
        { worker: false }
    )
    snapshot.documents.push({
        id: secondRoot,
        documentModel: documents[0],
        opening: 2
    })
    const state = new AppState({
        ...snapshot,
        activeDocumentId: leaf,
        activeSidebarTab: 'components'
    })
    const page = new FakeDocument()
    const controller = new AppController({ state, view: new AppView(page) })
    t.after(() => controller.dispose())
    await controller.init()
    const back = page.querySelector('#parentSheetButton')
    const rail = page.querySelector('#documentRail')
    assert.ok(!back.hidden)
    assert.ok(back.getAttribute('title').includes(child))
    back.dispatch('click')
    assert.equal(state.getSnapshot().activeDocumentId, child)
    assert.ok(back.getAttribute('title').includes(root))
    state.setValue('activeSidebarTab', 'project')
    const row = new FakeNode()
    row.setAttribute('data-document-id', child)
    row.setAttribute('data-sheet-path', JSON.stringify([secondRoot, child]))
    row.closest = (selector) => (selector === '[data-document-id]' ? row : null)
    rail.dispatch('click', { target: row })
    assert.ok(back.getAttribute('title').includes(secondRoot))
    const content = page.querySelector('#viewContent')
    content
        .querySelector('.schematic-svg')
        .dispatch('click', { target: sheetTarget(content) })
    assert.equal(state.getSnapshot().activeDocumentId, leaf)
    back.dispatch('click')
    assert.equal(state.getSnapshot().activeDocumentId, child)
    back.dispatch('click')
    assert.equal(state.getSnapshot().activeDocumentId, secondRoot)
    assert.ok(back.hidden)
})

test('folding a branch survives a redraw without selecting a file and following a link reveals it', async (t) => {
    const page = new FakeDocument()
    const state = new AppState({
        ...(await sheetSnapshot()),
        activeSidebarTab: 'project'
    })
    const controller = new AppController({ state, view: new AppView(page) })
    t.after(() => controller.dispose())
    await controller.init()
    const rail = page.querySelector('#documentRail')
    const toggle = new FakeNode()
    const root = state.getSnapshot().activeDocumentId
    toggle.setAttribute('data-sheet-toggle', JSON.stringify([root]))
    toggle.setAttribute('aria-expanded', 'true')
    toggle.closest = (selector) =>
        selector === '[data-sheet-toggle]' ? toggle : null
    rail.querySelectorAll = (selector) =>
        selector === '[data-sheet-toggle]' ? [toggle] : []
    rail.dispatch('click', { target: toggle })
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    assert.equal(state.getSnapshot().activeDocumentId, root)
    state.setValue('activeSidebarTab', 'components')
    toggle.setAttribute('aria-expanded', 'true')
    state.setValue('activeSidebarTab', 'project')
    assert.equal(toggle.getAttribute('aria-expanded'), 'false')
    const content = page.querySelector('#viewContent')
    toggle.setAttribute('aria-expanded', 'true')
    content
        .querySelector('.schematic-svg')
        .dispatch('click', { target: sheetTarget(content) })
    assert.equal(
        state.getSnapshot().activeDocumentId,
        'fake/out/leaf.kicad_sch'
    )
    assert.equal(toggle.getAttribute('aria-expanded'), 'true')
})
