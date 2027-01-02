import assert from 'node:assert/strict'
import test from 'node:test'
import { HeroPreviewDemoLoader } from '../../src/HeroPreviewDemoLoader.mjs'
import { AppView } from '../../src/ui/AppView.mjs'

/**
 * Minimal event target for landing-preview AppView tests.
 */
class FakeEventTarget {
    /** @type {Map<string, Set<(event: any) => void>>} */
    #listeners

    constructor() {
        this.#listeners = new Map()
    }

    /**
     * Registers one listener.
     * @param {string} type
     * @param {(event: any) => void} listener
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) {
            this.#listeners.set(type, new Set())
        }
        this.#listeners.get(type)?.add(listener)
    }

    /**
     * Dispatches one synthetic event.
     * @param {string} type
     * @param {Record<string, any>} [event]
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
 * Minimal class list for body class assertions.
 */
class FakeClassList {
    /** @type {Set<string>} */
    #tokens

    constructor() {
        this.#tokens = new Set()
    }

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
 * Minimal generic DOM node for landing-preview AppView tests.
 */
class FakeNode extends FakeEventTarget {
    /** @type {Map<string, string>} */
    #attributes

    constructor() {
        super()
        this.#attributes = new Map()
        this._innerHTML = ''
        this.textContent = ''
        this.value = ''
        this.hidden = false
        this.classList = new FakeClassList()
    }

    /**
     * Sets one attribute value.
     * @param {string} name
     * @param {string} value
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
        if (name === 'hidden') {
            this.hidden = true
        }
    }

    /**
     * Returns one attribute value.
     * @param {string} name
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * Removes one attribute value.
     * @param {string} name
     * @returns {void}
     */
    removeAttribute(name) {
        this.#attributes.delete(name)
        if (name === 'hidden') {
            this.hidden = false
        }
    }

    /**
     * Returns the closest matching node.
     * @param {string} _selector
     * @returns {any}
     */
    closest(_selector) {
        return null
    }

    /**
     * Returns matching child nodes.
     * @param {string} _selector
     * @returns {any[]}
     */
    querySelectorAll(_selector) {
        return []
    }

    /**
     * Returns one matching child node.
     * @param {string} _selector
     * @returns {any}
     */
    querySelector(_selector) {
        return null
    }

    /**
     * @param {string} value
     */
    set innerHTML(value) {
        this._innerHTML = String(value)
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this._innerHTML
    }
}

/**
 * Minimal 3D viewport node for hero-preview tests.
 */
class FakeScene3dViewportNode extends FakeNode {}

/**
 * Minimal 3D loading overlay node for hero-preview tests.
 */
class FakeScene3dLoadingNode extends FakeNode {}

/**
 * Hero preview screen fake that exposes 3D mount points after rendering.
 */
class FakeHeroPreviewScreenNode extends FakeNode {
    /** @type {Map<string, any>} */
    #nodesBySelector

    constructor() {
        super()
        this.#nodesBySelector = new Map()
    }

    /**
     * @param {string} value
     */
    set innerHTML(value) {
        this._innerHTML = String(value)
        this.#nodesBySelector = new Map()

        if (this._innerHTML.includes('data-scene-3d-viewport')) {
            this.#nodesBySelector.set(
                '[data-scene-3d-viewport]',
                new FakeScene3dViewportNode()
            )
        }

        if (this._innerHTML.includes('data-scene-3d-loading')) {
            this.#nodesBySelector.set(
                '[data-scene-3d-loading]',
                new FakeScene3dLoadingNode()
            )
        }
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this._innerHTML
    }

    /**
     * Returns one matching 3D mount node.
     * @param {string} selector
     * @returns {any}
     */
    querySelector(selector) {
        return this.#nodesBySelector.get(selector) || null
    }
}

/**
 * Minimal landing preview chip button node.
 */
class FakeHeroViewChipButton extends FakeNode {
    /**
     * @param {string} viewName
     */
    constructor(viewName) {
        super()
        this.setAttribute('data-view-chip', viewName)
    }

    /**
     * Returns the chip itself when the selector matches.
     * @param {string} selector
     * @returns {FakeHeroViewChipButton | null}
     */
    closest(selector) {
        return selector === '[data-view-chip]' ? this : null
    }
}

/**
 * Minimal landing preview chip container.
 */
class FakeHeroViewChipsNode extends FakeNode {
    /** @type {FakeHeroViewChipButton[]} */
    #buttons

    constructor() {
        super()
        this.#buttons = ['schematic', 'pcb', '3d', 'bom', 'diagnostics'].map(
            (viewName) => new FakeHeroViewChipButton(viewName)
        )
    }

    /**
     * Returns landing preview chip buttons.
     * @param {string} selector
     * @returns {FakeHeroViewChipButton[]}
     */
    querySelectorAll(selector) {
        return selector === '[data-view-chip]' ? this.#buttons : []
    }

    /**
     * Dispatches a click event as if one chip was selected.
     * @param {string} viewName
     * @returns {void}
     */
    clickChip(viewName) {
        const button = this.getChip(viewName)
        if (!button) return

        this.dispatch('click', {
            target: button,
            preventDefault() {}
        })
    }

    /**
     * Returns one chip button by view name.
     * @param {string} viewName
     * @returns {FakeHeroViewChipButton | null}
     */
    getChip(viewName) {
        return (
            this.#buttons.find(
                (entry) => entry.getAttribute('data-view-chip') === viewName
            ) || null
        )
    }
}

/**
 * Minimal document node with AppView constructor targets.
 */
class FakeDocument extends FakeEventTarget {
    /** @type {Map<string, any>} */
    #nodes

    constructor() {
        super()
        this.body = new FakeNode()
        this.#nodes = new Map([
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
            ['#heroPreviewScreen', new FakeHeroPreviewScreenNode()],
            ['#heroViewChips', new FakeHeroViewChipsNode()],
            ['#diagnosticsCount', new FakeNode()],
            ['#githubOpenForm', new FakeNode()],
            ['#githubUrlInput', new FakeNode()],
            ['#pcbStylerCta', new FakeNode()],
            ['#pcbStylerLink', new FakeNode()]
        ])
    }

    /**
     * Returns one node by selector.
     * @param {string} selector
     * @returns {any}
     */
    querySelector(selector) {
        return this.#nodes.get(selector) || null
    }
}

/**
 * Creates minimal document models for renderer-backed hero previews.
 * @returns {any[]}
 */
function createHeroPreviewDocuments() {
    const schematicDocument = {
        fileName: 'fake-sheet.SchDoc',
        kind: 'schematic',
        diagnostics: [{ severity: 'info', message: 'Fake sheet note' }],
        summary: { title: 'Fake sheet' },
        schematic: {
            sheet: { width: 200, height: 120 },
            lines: [
                {
                    x1: 20,
                    y1: 60,
                    x2: 180,
                    y2: 60,
                    color: '#000080',
                    width: 1
                }
            ],
            texts: [],
            components: [],
            pins: [],
            ports: [],
            crosses: []
        },
        bom: [
            {
                designators: ['R1'],
                quantity: 1,
                value: '10k',
                pattern: '0603',
                source: 'fake/resistor'
            }
        ]
    }
    const pcbDocument = {
        sourceFormat: 'kicad',
        fileName: 'fake-board.kicad_pcb',
        kind: 'pcb',
        diagnostics: [],
        summary: {
            title: 'Fake board',
            boardWidthMil: 1000,
            boardHeightMil: 500,
            componentCount: 1
        },
        pcb: {
            boardOutline: {
                minX: 0,
                minY: 0,
                widthMil: 1000,
                heightMil: 500,
                segments: [
                    { type: 'line', x1: 0, y1: 0, x2: 1000, y2: 0 },
                    { type: 'line', x1: 1000, y1: 0, x2: 1000, y2: 500 },
                    { type: 'line', x1: 1000, y1: 500, x2: 0, y2: 500 },
                    { type: 'line', x1: 0, y1: 500, x2: 0, y2: 0 }
                ]
            },
            layers: [{ name: 'Top Layer' }, { name: 'Bottom Layer' }],
            polygons: [],
            fills: [],
            tracks: [],
            vias: [],
            kicadBoard: {
                title: 'Fake board',
                bounds: { minX: 0, minY: 0, width: 25.4, height: 12.7 },
                outlines: [],
                pads: [],
                drawings: [],
                texts: []
            },
            components: [
                {
                    designator: 'U1',
                    x: 200,
                    y: 250,
                    rotation: 0,
                    layer: 'TOP',
                    pattern: 'QFN'
                }
            ]
        },
        bom: [
            {
                designators: ['U1'],
                quantity: 1,
                value: 'Controller',
                pattern: 'QFN',
                source: 'fake/controller'
            }
        ]
    }

    return [schematicDocument, pcbDocument]
}

/**
 * Verifies landing preview chips do not dispatch main viewer tab changes.
 */
test('AppView keeps landing preview chip clicks separate from main view changes', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const received = []

    view.bindViewChange((viewName) => {
        received.push(viewName)
    })
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())

    fakeDocument.querySelector('#heroViewChips').clickChip('diagnostics')

    assert.deepEqual(received, [])
    assert.match(
        fakeDocument.querySelector('#heroPreviewScreen').innerHTML,
        /hero-proof__diagnostics/
    )
    assert.equal(
        fakeDocument
            .querySelector('#heroViewChips')
            .getChip('diagnostics')
            ?.getAttribute('aria-pressed'),
        'true'
    )
})

/**
 * Verifies landing preview chip clicks answer immediately while demo
 * documents are still loading.
 */
test('AppView shows selected landing preview loading state before demo documents load', () => {
    const fakeDocument = new FakeDocument()
    new AppView(fakeDocument)
    const screen = fakeDocument.querySelector('#heroPreviewScreen')
    const chips = fakeDocument.querySelector('#heroViewChips')

    chips.clickChip('diagnostics')

    assert.match(screen.innerHTML, /hero-proof__summary/)
    assert.match(screen.innerHTML, /Preparing preview/)
    assert.equal(
        chips.getChip('diagnostics')?.getAttribute('aria-pressed'),
        'true'
    )
})

/**
 * Verifies landing preview chips render the supported views with real renderer
 * output instead of switching the main viewer.
 */
test('AppView renders renderer-backed landing previews for selected chips', () => {
    const fakeDocument = new FakeDocument()
    const view = new AppView(fakeDocument)
    const screen = fakeDocument.querySelector('#heroPreviewScreen')
    const chips = fakeDocument.querySelector('#heroViewChips')

    view.setHeroPreviewDocuments(createHeroPreviewDocuments())

    assert.match(screen.innerHTML, /hero-proof__svg--pcb/)
    assert.match(screen.innerHTML, /class="[^"]*(^|\s)pcb-svg(\s|")/)

    chips.clickChip('schematic')
    assert.match(screen.innerHTML, /hero-proof__svg--schematic/)
    assert.match(screen.innerHTML, /class="[^"]*(^|\s)schematic-svg(\s|")/)
    assert.equal(
        chips.getChip('schematic')?.getAttribute('aria-pressed'),
        'true'
    )

    chips.clickChip('bom')
    assert.match(screen.innerHTML, /bom-table|<table/)

    chips.clickChip('3d')
    assert.match(screen.innerHTML, /scene-3d/)
})

/**
 * Verifies the landing 3D preview mounts the real 3D controller.
 */
test('AppView mounts the renderer-backed 3D landing preview', () => {
    const fakeDocument = new FakeDocument()
    const createdScenes = []
    const view = new AppView(fakeDocument, {
        createScene3dController: (
            viewportNode,
            documentModel,
            options = {}
        ) => {
            const scene = {
                disposed: false,
                dispose() {
                    this.disposed = true
                }
            }
            createdScenes.push({ viewportNode, documentModel, options, scene })
            return scene
        }
    })
    const screen = fakeDocument.querySelector('#heroPreviewScreen')
    const chips = fakeDocument.querySelector('#heroViewChips')

    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    chips.clickChip('3d')

    assert.equal(createdScenes.length, 1)
    assert.ok(createdScenes[0].viewportNode instanceof FakeScene3dViewportNode)
    assert.match(screen.innerHTML, /scene-3d__loading-content/)
    assert.deepEqual(createdScenes[0].options.sessionAssets, [])
    assert.deepEqual(createdScenes[0].options.boardColors, {
        surfaceColor: 0x112436,
        edgeColor: 0x091523,
        coveredTrackColor: 0xff6647,
        coveredFillColor: 0x26303b
    })

    createdScenes[0].options.setLoadingVisible(false)
    assert.equal(
        screen.querySelector('[data-scene-3d-loading]')?.getAttribute('hidden'),
        'hidden'
    )

    chips.clickChip('pcb')
    assert.equal(createdScenes[0].scene.disposed, true)
})

/**
 * Creates an app view whose texts name their key and the current language.
 * @returns {{ view: AppView, screen: FakeHeroPreviewScreenNode, chips: FakeHeroViewChipsNode, scenes: { documentModel: object, sessionAssets: object[], disposed: boolean, setLoadingVisible: (visible: boolean) => void }[], loading: [string, boolean][], speak: (locale: string, documentModel?: object | null) => void }}
 */
function createSpeakingView() {
    const fakeDocument = new FakeDocument()
    const scenes = []
    const loading = []
    let language = 'en'
    const view = new AppView(fakeDocument, {
        translate: (key) => language + ':' + key,
        onLoadingChange: (source, visible) => loading.push([source, visible]),
        createScene3dController: (
            _viewport,
            documentModel,
            { sessionAssets, setLoadingVisible }
        ) => {
            const scene = {
                documentModel,
                sessionAssets,
                setLoadingVisible,
                disposed: false,
                /** Marks the runtime as ended. */
                dispose() {
                    this.disposed = true
                }
            }
            scenes.push(scene)
            return scene
        }
    })
    return {
        view,
        screen: fakeDocument.querySelector('#heroPreviewScreen'),
        chips: fakeDocument.querySelector('#heroViewChips'),
        scenes,
        loading,
        speak(locale, documentModel = null) {
            language = locale
            view.render({
                activeView: 'schematic',
                locale,
                parseStatus: 'idle',
                statusMessage: '',
                activeFileName: '',
                documents: [],
                activeDocumentId: '',
                documentModel
            })
        }
    }
}

/**
 * Verifies every preview with texts of the app follows the language.
 */
test('the landing preview follows the language of the app', () => {
    const { view, screen, chips, scenes, speak } = createSpeakingView()
    speak('en')
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())

    for (const [chip, text] of [
        ['bom', 'bom.designators'],
        ['diagnostics', 'diagnostics.messagesOne'],
        ['3d', 'scene3d.title']
    ]) {
        speak('en')
        chips.clickChip(chip)
        assert.ok(screen.innerHTML.includes('en:' + text), chip)
        speak('de')
        assert.ok(screen.innerHTML.includes('de:' + text), chip)
        assert.equal(screen.innerHTML.includes('en:'), false, chip)
    }
    // The 3D view of the earlier language ended before the next one began.
    assert.deepEqual(
        scenes.map((scene) => scene.disposed),
        [true, false]
    )
})

/**
 * Verifies nothing is drawn before the demo is there, whatever the language
 * is, and that the same language does not draw a preview again.
 */
test('a language change draws nothing before the first preview', () => {
    const { view, screen, speak } = createSpeakingView()
    screen.innerHTML = ''

    speak('en')
    speak('de')
    assert.equal(screen.innerHTML, '')

    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    screen.innerHTML = 'drawn once'
    speak('de')
    assert.equal(screen.innerHTML, 'drawn once')
})

/**
 * Verifies the preview of a hidden landing page waits until it shows again.
 */
test('the preview behind an open document changes with the landing page', () => {
    const { view, screen, chips, speak } = createSpeakingView()
    speak('en')
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    chips.clickChip('bom')

    speak('de', createHeroPreviewDocuments()[1])
    assert.ok(screen.innerHTML.includes('en:bom.designators'))
    speak('de')
    assert.ok(screen.innerHTML.includes('de:bom.designators'))
})

/**
 * Verifies the picture of the parts list has no controls, since nothing
 * answers them on the landing page.
 */
test('the landing preview shows the parts list without its controls', () => {
    const { view, screen, chips, speak } = createSpeakingView()
    speak('en')
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    chips.clickChip('bom')

    assert.match(screen.innerHTML, /<th scope="col">en:bom\.designators<\/th>/)
    assert.match(screen.innerHTML, /<td>10k<\/td>/)
    assert.doesNotMatch(screen.innerHTML, /<input|<button|data-bom-search/)
})

/**
 * Verifies the landing page shows the board without a click, exactly as its
 * tab draws it, and starts no 3D runtime for it.
 */
test('the landing page starts with the live board of the PCB tab', () => {
    const { view, screen, chips, scenes } = createSpeakingView()
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())

    const start = screen.innerHTML
    assert.match(start, /hero-proof__svg--pcb/)
    assert.equal(chips.getChip('pcb').getAttribute('aria-pressed'), 'true')
    assert.equal(scenes.length, 0)

    chips.clickChip('schematic')
    assert.match(screen.innerHTML, /hero-proof__svg--schematic/)
    chips.clickChip('pcb')
    assert.equal(screen.innerHTML, start)
})

/**
 * Verifies a tab chosen while the demo loads is not replaced by the board.
 */
test('a tab chosen before the demo is ready stays selected', () => {
    const { view, screen, chips } = createSpeakingView()
    chips.clickChip('bom')
    assert.match(screen.innerHTML, /en:preview\.loading/)

    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    assert.match(screen.innerHTML, /en:bom\.designators/)
    assert.equal(chips.getChip('bom').getAttribute('aria-pressed'), 'true')
    assert.equal(chips.getChip('pcb').getAttribute('aria-pressed'), 'false')
})

test('one preview load spans waiting for documents, 3D assets and a remounted scene', async () => {
    const { view, chips, scenes, speak, loading } = createSpeakingView()
    speak('en')
    assert.deepEqual(loading, [])
    chips.clickChip('3d')
    assert.deepEqual(loading, [['preview', true]])
    view.setHeroPreviewDocuments(createHeroPreviewDocuments(), async () => [])
    await Promise.resolve()
    scenes[0].setLoadingVisible(true)
    speak('de')
    assert.ok(scenes[0].disposed)
    scenes[0].setLoadingVisible(false)
    assert.deepEqual(loading, [['preview', true]])
    scenes[1].setLoadingVisible(false)
    scenes[1].setLoadingVisible(false)
    chips.clickChip('pcb')
    scenes[1].setLoadingVisible(true)
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false]
    ])
})

test('opening a document silences the preview until a pending demo is visible again', () => {
    const { view, chips, speak, loading } = createSpeakingView()
    const models = createHeroPreviewDocuments()
    chips.clickChip('diagnostics')
    speak('en', models[1])
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false]
    ])
    speak('en')
    view.setHeroPreviewDocuments(models)
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false],
        ['preview', true],
        ['preview', false]
    ])
})

test('failed demo parsing ends the visible preview load without disabling a retry', async () => {
    const { view, chips, screen, loading } = createSpeakingView()
    let available = false
    chips.clickChip('3d')
    const options = {
        fetcher: async () => new Response('demo'),
        parser: {
            /** Simulates the parser recovering on a later attempt. */
            parseEntries() {
                if (!available) throw new Error('Demo unavailable')
                return { documents: createHeroPreviewDocuments() }
            }
        }
    }
    assert.equal(await HeroPreviewDemoLoader.load(view, options), false)
    assert.match(screen.innerHTML, /en:preview\.unavailable/)
    chips.clickChip('pcb')
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false]
    ])
    available = true
    assert.equal(await HeroPreviewDemoLoader.load(view, options), true)
    assert.match(screen.innerHTML, /hero-proof__svg--pcb/)
})

test('3D reuses the PCB and caches the models after a cancelled download', async () => {
    const { view, chips, screen, scenes, loading } = createSpeakingView()
    const requests = []
    const documents = createHeroPreviewDocuments()
    const assets = [{ name: 'models/block.wrl', bytes: new Uint8Array([1]) }]
    view.setHeroPreviewDocuments(
        documents,
        (signal) => new Promise((resolve) => requests.push({ signal, resolve }))
    )
    chips.clickChip('pcb')
    assert.equal(requests.length, 0)
    chips.clickChip('3d')
    chips.clickChip('3d')
    assert.equal(requests.length, 1)
    chips.clickChip('diagnostics')
    assert.ok(requests[0].signal.aborted)
    requests[0].resolve([{ name: 'stale.wrl' }])
    await Promise.resolve()
    assert.equal(scenes.length, 0)
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false]
    ])
    assert.match(screen.innerHTML, /hero-proof__diagnostics/)
    assert.match(screen.innerHTML, /hero-proof__backdrop" aria-hidden="true"/)
    chips.clickChip('3d')
    requests[1].resolve(assets)
    await Promise.resolve()
    chips.clickChip('3d')
    assert.equal(scenes.length, 1)
    chips.clickChip('bom')
    assert.ok(scenes[0].disposed)
    chips.clickChip('3d')
    assert.equal(requests.length, 2)
    assert.equal(scenes.length, 2)
    for (const scene of scenes) {
        assert.equal(scene.documentModel, documents[1])
        assert.equal(scene.sessionAssets, assets)
    }
})

test('failed model loading keeps the local board and opening a project releases its canvas', async () => {
    const { view, chips, screen, scenes, speak, loading } = createSpeakingView()
    const models = createHeroPreviewDocuments()
    view.setHeroPreviewDocuments(models, async () => {
        throw new Error('Demo unavailable')
    })
    chips.clickChip('3d')
    await Promise.resolve()
    assert.equal(scenes.length, 1)
    assert.equal(scenes[0].documentModel, models[1])
    assert.deepEqual(scenes[0].sessionAssets, [])
    assert.match(screen.innerHTML, /data-scene-3d-viewport/)
    speak('de', models[1])
    assert.ok(scenes[0].disposed)

    // The board waits on the landing page, without a second 3D runtime.
    speak('de')
    assert.match(screen.innerHTML, /hero-proof__svg--pcb/)
    assert.equal(chips.getChip('pcb').getAttribute('aria-pressed'), 'true')
    assert.equal(scenes.length, 1)
    assert.deepEqual(loading, [
        ['preview', true],
        ['preview', false]
    ])
})
