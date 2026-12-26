import assert from 'node:assert/strict'
import test from 'node:test'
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
    #images = []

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
        this.#images = []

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

    /** Keep the actual nodes installed as the light and dark cover. */
    replaceChildren(...images) {
        this.innerHTML = ''
        this.#images = images
    }

    /** Return the cover images until the live renderer replaces them. */
    querySelectorAll(selector) {
        return selector === 'img' ? this.#images : []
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

    /** @param {FakeNode | null} close Optional landing preview close button. */
    constructor(close = null) {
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
            ['#heroPreviewClose', close],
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
 * Verifies landing preview chip clicks leave the static fallback immediately
 * while demo documents are still loading.
 */
test('AppView shows selected landing preview loading state before demo documents load', () => {
    const fakeDocument = new FakeDocument()
    new AppView(fakeDocument)
    const screen = fakeDocument.querySelector('#heroPreviewScreen')
    const chips = fakeDocument.querySelector('#heroViewChips')

    screen.innerHTML =
        '<img class="hero-proof__fallback--light" src="/light-preview.png" alt="">' +
        '<img class="hero-proof__fallback--dark" src="/dark-preview.png" alt="">'

    chips.clickChip('diagnostics')

    assert.doesNotMatch(
        screen.innerHTML,
        /hero-proof__fallback--(?:light|dark)/
    )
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
 * @param {FakeDocument} [fakeDocument] Page with optional cover controls.
 * @returns {{ view: AppView, screen: FakeHeroPreviewScreenNode, chips: FakeHeroViewChipsNode, scenes: { documentModel: object, sessionAssets: object[], disposed: boolean }[], speak: (locale: string, documentModel?: object | null) => void }}
 */
function createSpeakingView(fakeDocument = new FakeDocument()) {
    const scenes = []
    let language = 'en'
    const view = new AppView(fakeDocument, {
        translate: (key) => language + ':' + key,
        createScene3dController: (
            _viewport,
            documentModel,
            { sessionAssets }
        ) => {
            const scene = {
                documentModel,
                sessionAssets,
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
 * Verifies the static picture stays until the first preview, whatever the
 * language is, and that the same language does not draw a preview again.
 */
test('a language change before the first preview keeps the picture', () => {
    const { view, screen, speak } = createSpeakingView()
    screen.innerHTML = '<img src="/preview.png" alt="">'

    speak('en')
    speak('de')
    assert.equal(screen.innerHTML, '<img src="/preview.png" alt="">')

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

test('the cover remains until a visitor chooses a live preview', () => {
    const doc = new FakeDocument()
    const screen = doc.querySelector('#heroPreviewScreen')
    screen.dataset = { previewCover: '3d' }
    screen.innerHTML = '<img alt="Board">'
    const view = new AppView(doc)

    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    assert.equal(screen.innerHTML, '<img alt="Board">')
    doc.querySelector('#heroViewChips').clickChip('3d')
    assert.match(screen.innerHTML, /data-scene-3d-viewport/)
    doc.querySelector('#heroViewChips').clickChip('schematic')
    assert.match(screen.innerHTML, /hero-proof__svg--schematic/)
})

/** Mount the optional close control next to a pair of themed cover images. */
function createCoverView() {
    const close = new FakeNode()
    const doc = new FakeDocument(close)
    const proof = new FakeNode()
    const screen = doc.querySelector('#heroPreviewScreen')
    const chips = doc.querySelector('#heroViewChips')
    const buttons = chips.querySelectorAll('[data-view-chip]')
    for (const button of buttons) {
        button.focus = () => (doc.activeElement = button)
    }
    proof.contains = (node) => node === close || buttons.includes(node)
    screen.closest = (selector) => (selector === '.hero-proof' ? proof : null)
    screen.dataset = { previewCover: 'pcb' }
    const images = [new FakeNode(), new FakeNode()]
    for (const image of images) {
        image.setAttribute('data-i18n-attr', 'alt:home.board')
        image.alt = 'Board'
    }
    screen.replaceChildren(...images)
    return { ...createSpeakingView(doc), doc, proof, close, images }
}

test('closing a live 3D preview restores both original images in the current language', () => {
    const { view, doc, screen, chips, close, images, scenes, speak } =
        createCoverView()
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    assert.equal(close.hidden, true)
    chips.clickChip('schematic')
    chips.clickChip('3d')
    assert.equal(close.hidden, false)
    assert.equal(screen.querySelectorAll('img').length, 0)
    speak('de')
    assert.equal(scenes.at(-1).disposed, false)
    close.dispatch('click')

    assert.equal(close.hidden, true)
    assert.ok(scenes.every((scene) => scene.disposed))
    assert.equal(doc.activeElement, chips.getChip('3d'))
    assert.equal(chips.getChip('3d').getAttribute('aria-pressed'), 'false')
    assert.equal(chips.getChip('pcb').getAttribute('aria-pressed'), 'true')
    const restored = screen.querySelectorAll('img')
    assert.equal(restored.length, 2)
    for (const [index, image] of images.entries()) {
        assert.equal(restored[index], image)
        assert.equal(image.alt, 'de:home.board')
    }
})

test('Escape stays inside the focused preview and late documents do not reopen it', () => {
    const { view, doc, screen, proof, chips, close, images } = createCoverView()
    chips.clickChip('bom')
    doc.activeElement = doc.querySelector('#githubUrlInput')
    proof.dispatch('keydown', { key: 'Escape' })
    assert.equal(close.hidden, false)
    assert.match(screen.innerHTML, /en:preview\.loading/)

    doc.activeElement = close
    proof.dispatch('keydown', { key: 'Escape' })
    assert.equal(doc.activeElement, chips.getChip('bom'))
    assert.equal(close.hidden, true)
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    assert.equal(screen.querySelectorAll('img')[0], images[0])
    chips.clickChip('pcb')
    assert.match(screen.innerHTML, /hero-proof__svg--pcb/)
    assert.equal(close.hidden, false)
    proof.dispatch('keydown', { key: 'Escape' })
    assert.equal(doc.activeElement, chips.getChip('pcb'))
    assert.equal(close.hidden, true)
})

test('a preview without original images never shows the return control', () => {
    const close = new FakeNode()
    const doc = new FakeDocument(close)
    const view = new AppView(doc)
    view.setHeroPreviewDocuments(createHeroPreviewDocuments())
    doc.querySelector('#heroViewChips').clickChip('schematic')
    assert.equal(close.hidden, true)
    assert.match(
        doc.querySelector('#heroPreviewScreen').innerHTML,
        /hero-proof__svg--schematic/
    )
})

test('3D reuses the PCB and caches the models after a cancelled download', async () => {
    const { view, chips, screen, scenes } = createCoverView()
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
    const { view, chips, screen, scenes, speak, images } = createCoverView()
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
    assert.equal(screen.querySelectorAll('img')[0], images[0])
})
