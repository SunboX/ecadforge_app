import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../../src/AppController.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { AppView } from '../../src/ui/AppView.mjs'

/** Longer than any message stays open by itself. */
const LONG_WAIT_MS = 60_000

/**
 * Minimal DOM node that stores attributes, text, markup, and listeners.
 */
class FakeNode {
    /** @type {Map<string, string>} */
    #attributes = new Map()

    /** @type {Map<string, ((event: any) => void)[]>} */
    #listeners = new Map()

    /** @type {string} */
    #markup = ''

    constructor() {
        this.classList = {
            /** Ignores class changes. */
            add() {},
            /** Ignores class changes. */
            remove() {}
        }
        this.style = {}
        this.textContent = ''
        this.value = ''
        this.files = null
        this.isPointedAt = false
        this.renderCount = 0
    }

    /** Ignores child nodes such as the export progress dialog. */
    appendChild() {}

    /** Ignores the click that starts a download. */
    click() {}

    /** Ignores that the node leaves the page. */
    remove() {}

    /**
     * Counts how often the content was replaced.
     * @param {string} value Markup.
     */
    set innerHTML(value) {
        this.renderCount += 1
        this.#markup = String(value)
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this.#markup
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) ?? null
    }

    /**
     * @param {string} name Attribute name.
     * @returns {void}
     */
    removeAttribute(name) {
        this.#attributes.delete(name)
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, [
            ...(this.#listeners.get(type) || []),
            listener
        ])
    }

    /**
     * Runs all listeners of one event type.
     * @param {string} type Event type.
     * @param {object} [event] Event payload.
     * @returns {void}
     */
    dispatch(type, event = {}) {
        for (const listener of this.#listeners.get(type) || []) {
            listener({ preventDefault() {}, stopPropagation() {}, ...event })
        }
    }

    /**
     * Returns whether the pointer rests on the node.
     * @param {string} selector Selector.
     * @returns {boolean}
     */
    matches(selector) {
        return this.isPointedAt && selector.includes(':hover')
    }

    /**
     * @returns {null}
     */
    querySelector() {
        return null
    }

    /**
     * @returns {any[]}
     */
    querySelectorAll() {
        return []
    }
}

/**
 * Minimal document with the app shell nodes these tests look at.
 */
class FakeDocument extends FakeNode {
    /** @type {Map<string, FakeNode>} */
    #nodes

    /** @type {() => Promise<any>} Answers the folder picker of the window. */
    pickFolder = async () => {
        throw new DOMException('The user aborted a request.', 'AbortError')
    }

    constructor() {
        super()
        this.body = new FakeNode()
        this.defaultView = {
            showDirectoryPicker: async () => this.pickFolder()
        }
        this.#nodes = new Map(
            [
                '#brandHomeLink',
                '#documentRail',
                '#fileInput',
                '#folderInput',
                '#landingStatusMessage',
                '#statusMessage',
                '#viewContent',
                '#viewTabs',
                '#viewerStatus',
                '#viewerStatusDismiss',
                '#viewerStatusMessage'
            ].map((selector) => [selector, new FakeNode()])
        )
        this.querySelector('#viewerStatusDismiss').setAttribute('hidden', '')
    }

    /**
     * @returns {FakeNode}
     */
    createElement() {
        return new FakeNode()
    }

    /**
     * @param {string} selector Selector.
     * @returns {FakeNode | null}
     */
    querySelector(selector) {
        return this.#nodes?.get(selector) || null
    }
}

/**
 * The running app with a fake document, parser, and export services.
 */
class RunningApp {
    /** @type {FakeDocument} */
    #document = new FakeDocument()

    /** @type {AppState} */
    state = new AppState()

    /** @type {{ resolve: (result: object) => void, reject: (error: Error) => void } | null} */
    parse = null

    /** @type {() => object} */
    exportResult = () => ({})

    /**
     * Starts the app, opens documents, and closes the message about them.
     * @param {...string} fileNames Documents to open.
     * @returns {Promise<RunningApp>}
     */
    static async start(...fileNames) {
        const app = new RunningApp()
        const controller = new AppController({
            state: app.state,
            view: new AppView(app.#document, { storage: null }),
            parser: {
                parseEntries: () =>
                    new Promise((resolve, reject) => {
                        app.parse = { resolve, reject }
                    })
            },
            selectedPartExportService: {
                export: async () => app.exportResult()
            },
            pcbAssemblyExportService: {
                export: async () => app.exportResult()
            }
        })
        await controller.init()
        if (fileNames.length) {
            await app.choose(...fileNames)
            await app.finishParse(...fileNames.map(createDocument))
            app.closeMessage()
        }
        return app
    }

    /**
     * Returns one node of the app shell.
     * @param {string} selector Selector.
     * @returns {FakeNode}
     */
    node(selector) {
        return this.#document.querySelector(selector)
    }

    /**
     * Returns what the message box over the document shows.
     * @returns {{ text: string, status: string | null, canClose: boolean }}
     */
    box() {
        return {
            text: this.node('#viewerStatusMessage').textContent,
            status: this.node('#viewerStatus').getAttribute('data-status'),
            canClose:
                this.node('#viewerStatusDismiss').getAttribute('hidden') ===
                null
        }
    }

    /**
     * Selects local files in the file picker.
     * @param {...string} names File names.
     * @returns {Promise<void>}
     */
    async choose(...names) {
        const input = this.node('#fileInput')
        input.files = names.map((name) => ({
            name,
            arrayBuffer: async () => new ArrayBuffer(8)
        }))
        input.dispatch('change')
        await RunningApp.#settle()
    }

    /**
     * Clicks "Open folder" and answers the folder picker.
     * @param {() => Promise<any>} pickFolder Returns the chosen folder handle or rejects like a closed picker.
     * @returns {Promise<void>}
     */
    async openFolder(pickFolder) {
        this.#document.pickFolder = pickFolder
        this.node('#folderInput').dispatch('click')
        await RunningApp.#settle()
    }

    /**
     * Lets the running parse fail.
     * @param {string} message Parser message.
     * @returns {Promise<void>}
     */
    async failParse(message) {
        this.parse.reject(new Error(message))
        await RunningApp.#settle()
    }

    /**
     * Lets the running parse return documents.
     * @param {...object} documents Parsed documents.
     * @returns {Promise<void>}
     */
    async finishParse(...documents) {
        this.parse.resolve({ documents })
        await RunningApp.#settle()
    }

    /**
     * Clicks an export button in the sidebar.
     * @param {'pcb-assembly' | 'selected-part'} kind Kind of the button.
     * @param {string} format Export format.
     * @returns {Promise<void>}
     */
    async export(kind, format) {
        const attribute = `data-${kind}-export-format`
        const button = new FakeNode()
        button.setAttribute(attribute, format)
        this.node('#documentRail').dispatch('click', {
            target: {
                closest: (selector) =>
                    selector === `[${attribute}]` ? button : null
            }
        })
        await RunningApp.#settle()
    }

    /**
     * Clicks the button that closes the message box.
     * @returns {void}
     */
    closeMessage() {
        this.node('#viewerStatusDismiss').dispatch('click')
    }

    /**
     * Lets all pending promises finish.
     * @returns {Promise<void>}
     */
    static async #settle() {
        for (let turn = 0; turn < 5; turn += 1) {
            await new Promise((resolve) => setImmediate(resolve))
        }
    }
}

/**
 * Creates a fake schematic document.
 * @param {string} fileName File name.
 * @returns {object}
 */
function createDocument(fileName) {
    return {
        fileName,
        kind: 'schematic',
        diagnostics: [],
        summary: { title: fileName },
        schematic: {
            sheet: { width: 200, height: 100 },
            lines: [],
            texts: [],
            components: [],
            pins: [],
            ports: [],
            crosses: []
        },
        bom: []
    }
}

/**
 * Verifies the case that used to fail silently.
 */
test('a failed load is reported over the open document, which stays untouched', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')
    const content = app.node('#viewContent')
    const { innerHTML: markup, renderCount } = content
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })

    await app.choose('broken.zip')
    assert.deepEqual(app.box(), {
        text: 'Parsing ECAD files in the browser...',
        status: 'loading',
        canClose: true
    })

    await app.failParse('Failed to parse broken.zip: ZIP archive is truncated.')
    const failure = {
        text: 'Failed to parse broken.zip: ZIP archive is truncated.',
        status: 'error',
        canClose: true
    }
    assert.deepEqual(app.box(), failure)

    const snapshot = app.state.getSnapshot()
    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.activeFileName, 'open.SchDoc')
    // The content area is a live region of its own: rendering it again would
    // make a screen reader read the whole drawing around the message.
    assert.equal(content.renderCount, renderCount)
    assert.equal(content.innerHTML, markup)

    t.mock.timers.tick(LONG_WAIT_MS)
    assert.deepEqual(app.box(), failure)
})

/**
 * Verifies a failure replaces the loading message only once it happened.
 */
test('the loading message stays as long as the load takes', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')

    await app.choose('large.zip')
    t.mock.timers.tick(LONG_WAIT_MS)
    assert.equal(app.box().status, 'loading')

    await app.finishParse(createDocument('second.SchDoc'))
    assert.equal(app.box().status, 'ready')
    assert.match(app.box().text, /^Design loaded locally\./u)
    assert.equal(app.state.getSnapshot().documents.length, 2)
})

/**
 * Verifies messages that need no reaction make room for the document again.
 */
test('a success message closes by itself unless the pointer rests on it', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')
    await app.choose('second.SchDoc')
    await app.finishParse(createDocument('second.SchDoc'))

    app.node('#viewerStatus').isPointedAt = true
    t.mock.timers.tick(LONG_WAIT_MS)
    assert.equal(app.box().status, 'ready')

    app.node('#viewerStatus').isPointedAt = false
    t.mock.timers.tick(LONG_WAIT_MS)
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
})

/**
 * Verifies a second failure with the same text is noticed and announced.
 */
test('the same failure twice is reported twice', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')
    await app.choose('notes.txt')
    const failure = app.box()
    assert.match(failure.text, /^This file type is not supported yet\./u)
    assert.equal(failure.status, 'error')

    // Still open: the text has to go before it comes back, because screen
    // readers only announce changes.
    await app.choose('notes.txt')
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
    t.mock.timers.tick(1000)
    assert.deepEqual(app.box(), failure)

    app.closeMessage()
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
    await app.choose('notes.txt')
    assert.deepEqual(app.box(), failure)
})

/**
 * Verifies only new messages open the box.
 */
test('a closed message does not return with another tab or document', async () => {
    const app = await RunningApp.start('first.SchDoc', 'second.SchDoc')
    await app.choose('notes.txt')

    app.state.setValue('activeView', 'bom')
    assert.equal(app.box().status, 'error')

    app.closeMessage()
    app.state.setValue('activeView', 'schematic')
    app.state.setValue(
        'activeDocumentId',
        app.state.getSnapshot().documents[0].id
    )
    app.state.setValue('activeSidebarTab', 'layers')
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
})

/**
 * Verifies messages that do not come from the app state.
 */
test('exports report their file over the open document', async () => {
    const app = await RunningApp.start('open.SchDoc')
    app.exportResult = () => ({
        fileName: 'open-assembly.step',
        bytes: new Uint8Array(),
        archiveName: 'open-part.zip',
        archiveBytes: new Uint8Array()
    })

    await app.export('pcb-assembly', 'step')
    assert.deepEqual(app.box(), {
        text: 'Exported open-assembly.step',
        status: 'ready',
        canClose: true
    })
    await app.export('selected-part', 'kicad')
    assert.deepEqual(app.box(), {
        text: 'Exported open-part.zip',
        status: 'ready',
        canClose: true
    })
})

/**
 * Verifies each kind of export marks its failure, so that it does not vanish.
 */
test('failed exports stay over the open document as errors', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')
    app.exportResult = () => {
        throw new Error('No board outline found.')
    }

    for (const [kind, format, message] of [
        [
            'pcb-assembly',
            'step',
            /^PCB assembly export failed: No board outline found\.$/u
        ],
        // The fake document has no placements that could be exported.
        ['pcb-assembly', 'pick-place-csv', /^Manufacturing export failed: ./u],
        [
            'selected-part',
            'kicad',
            /^Selected part export failed: No board outline found\.$/u
        ]
    ]) {
        await app.export(kind, format)
        t.mock.timers.tick(LONG_WAIT_MS)
        assert.match(app.box().text, message)
        assert.equal(app.box().status, 'error')
    }
})

/**
 * Verifies a success after a failure does not look like another failure.
 */
test('companion files added after a failed load are no error', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const app = await RunningApp.start('open.SchDoc')
    await app.choose('broken.zip')
    await app.failParse('ZIP archive is truncated.')

    await app.choose('Housing.step')
    assert.deepEqual(app.box(), {
        text: 'Companion libraries and 3D assets added to the current session.',
        status: 'ready',
        canClose: true
    })
    assert.equal(app.state.getSnapshot().parseStatus, 'ready')
})

/**
 * Verifies companion files do not end a load that is still running.
 */
test('companion files added during a load keep the load running', async () => {
    const app = await RunningApp.start()
    await app.choose('large.zip')
    await app.choose('Housing.step')

    assert.equal(app.state.getSnapshot().parseStatus, 'loading')
})

/**
 * Verifies the landing page keeps its own places for messages.
 */
test('without an open document messages stay on the landing page', async () => {
    const app = await RunningApp.start()
    const empty = { text: '', status: null, canClose: false }

    assert.match(app.node('#statusMessage').textContent, /^Drop \.PcbDoc/u)
    assert.deepEqual(app.box(), empty)

    await app.choose('broken.zip')
    await app.failParse('ZIP archive is truncated.')
    const banner = app.node('#landingStatusMessage')
    assert.equal(banner.textContent, 'ZIP archive is truncated.')
    assert.equal(banner.getAttribute('data-status'), 'error')
    assert.equal(banner.getAttribute('hidden'), null)
    assert.deepEqual(app.box(), empty)
})

/**
 * Verifies a model opened alone is answered next to the opening buttons, and
 * that the answer goes when the design follows or the session starts again.
 */
test('a model without a design is answered on the landing page', async () => {
    const app = await RunningApp.start()
    const banner = app.node('#landingStatusMessage')

    await app.choose('body.step')
    assert.match(banner.textContent, /now open the board or schematic/u)
    assert.equal(banner.getAttribute('data-status'), 'idle')
    assert.equal(banner.getAttribute('hidden'), null)
    assert.equal(app.node('#statusMessage').getAttribute('hidden'), 'hidden')

    await app.choose('open.SchDoc')
    await app.finishParse(createDocument('open.SchDoc'))
    assert.equal(banner.getAttribute('hidden'), 'hidden')
    assert.equal(app.state.getSnapshot().sessionAssets.length, 1)

    await app.choose('second.step')
    assert.match(app.box().text, /^Companion libraries and 3D assets added/u)
    assert.equal(banner.getAttribute('hidden'), 'hidden')

    app.node('#brandHomeLink').dispatch('click')
    assert.equal(banner.getAttribute('hidden'), 'hidden')
    assert.match(app.node('#statusMessage').textContent, /^Drop \.PcbDoc/u)
})

/**
 * Verifies a message does not outlive the document it was shown over.
 */
test('returning to the landing page closes the message', async () => {
    const app = await RunningApp.start('open.SchDoc')
    await app.choose('notes.txt')
    assert.equal(app.box().status, 'error')

    app.node('#brandHomeLink').dispatch('click')
    assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
    assert.match(app.node('#statusMessage').textContent, /^Drop \.PcbDoc/u)
})

/**
 * Creates a folder handle that lists files of the given names.
 * @param {...string} names File names.
 * @returns {{ kind: string, name: string, entries: () => AsyncGenerator<[string, object]> }}
 */
function createFolder(...names) {
    return {
        kind: 'directory',
        name: 'Folder',
        async *entries() {
            for (const name of names) {
                yield [
                    name,
                    {
                        kind: 'file',
                        name,
                        getFile: async () => ({
                            name,
                            arrayBuffer: async () => new ArrayBuffer(8)
                        })
                    }
                ]
            }
        }
    }
}

/**
 * Creates a folder handle of a folder that vanished after it was chosen.
 * @returns {{ kind: string, name: string, entries: () => AsyncGenerator<never> }}
 */
function createVanishedFolder() {
    return {
        kind: 'directory',
        name: 'Folder',
        async *entries() {
            throw new DOMException(
                'A requested file or directory could not be found at the time an operation was processed.',
                'NotFoundError'
            )
        }
    }
}

/** Chosen folders that open nothing, and what the app says about them. */
const FOLDERS_THAT_OPEN_NOTHING = [
    {
        folder: () => createFolder('notes.txt', 'board.jpg'),
        message:
            /^No supported design file was found in this folder or its subfolders\./u
    },
    {
        folder: createVanishedFolder,
        message: /^The folder could not be read, so nothing was opened\./u
    }
]

/**
 * Verifies the cases where "Open folder" used to do nothing on the landing page.
 */
test('a chosen folder that opens nothing is reported on the landing page', async () => {
    for (const { folder, message } of FOLDERS_THAT_OPEN_NOTHING) {
        const app = await RunningApp.start()
        await app.openFolder(async () => folder())

        const banner = app.node('#landingStatusMessage')
        assert.match(banner.textContent, message)
        assert.equal(banner.getAttribute('data-status'), 'error')
        assert.equal(banner.getAttribute('hidden'), null)
        assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
        assert.equal(app.state.getSnapshot().documents.length, 0)
    }
})

/**
 * Verifies the same cases over an open document, which stays as it was.
 */
test('a chosen folder that opens nothing is reported over the open document, which stays open', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    for (const { folder, message } of FOLDERS_THAT_OPEN_NOTHING) {
        const app = await RunningApp.start('open.SchDoc')
        const content = app.node('#viewContent')
        const { innerHTML: markup, renderCount } = content

        await app.openFolder(async () => folder())
        t.mock.timers.tick(LONG_WAIT_MS)

        assert.match(app.box().text, message)
        assert.equal(app.box().status, 'error')
        assert.equal(app.box().canClose, true)
        const snapshot = app.state.getSnapshot()
        assert.equal(snapshot.documents.length, 1)
        assert.equal(snapshot.activeFileName, 'open.SchDoc')
        assert.equal(content.renderCount, renderCount)
        assert.equal(content.innerHTML, markup)
    }
})

/**
 * Verifies closing the folder picker changes nothing, with or without an open
 * document.
 */
test('closing the folder picker reports nothing', async () => {
    for (const fileNames of [[], ['open.SchDoc']]) {
        const app = await RunningApp.start(...fileNames)
        let stateChanges = -1
        app.state.subscribe(() => {
            stateChanges += 1
        })

        await app.openFolder(async () => {
            throw new DOMException('The user aborted a request.', 'AbortError')
        })

        assert.equal(stateChanges, 0)
        assert.deepEqual(app.box(), { text: '', status: null, canClose: false })
        assert.equal(
            app.node('#landingStatusMessage').getAttribute('hidden'),
            'hidden'
        )
        assert.equal(app.state.getSnapshot().documents.length, fileNames.length)
    }
})

/**
 * Verifies a folder with a supported file still opens it.
 */
test('a chosen folder with a supported file opens it', async () => {
    const app = await RunningApp.start()
    await app.openFolder(async () => createFolder('notes.txt', 'open.SchDoc'))
    assert.equal(app.state.getSnapshot().parseStatus, 'loading')

    await app.finishParse(createDocument('open.SchDoc'))
    assert.equal(app.state.getSnapshot().activeFileName, 'open.SchDoc')
})
