import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { StartupSourceResolver } from '../src/StartupSourceResolver.mjs'

/**
 * Minimal view fake that records state snapshots from controller renders.
 */
class FakeView {
    /** @type {any[]} */
    snapshots = []

    /** @type {((documentId: string) => void) | null} */
    #documentSelectionCallback = null

    /** @returns {void} */
    bindFileSelection() {}

    /** @returns {void} */
    bindDrop() {}

    /**
     * @param {(view: string) => void} callback Selects a view tab.
     * @returns {void}
     */
    bindViewChange(callback) {
        this.chooseView = callback
    }

    /**
     * @param {(documentId: string) => void} callback Document callback.
     * @returns {void}
     */
    bindDocumentSelection(callback) {
        this.#documentSelectionCallback = callback
    }

    /**
     * @param {() => void} callback Returns to the landing page.
     * @returns {void}
     */
    bindHomeNavigation(callback) {
        this.goHome = callback
    }

    /** @returns {void} */
    bindDemoSelection() {}

    /** @returns {void} */
    bindGitHubOpen() {}

    /** @returns {void} */
    bindLocalOpen() {}

    /** @returns {void} */
    bindPcbStylerClick() {}

    /** @returns {void} */
    setPcbStylerLink() {}

    /** @returns {boolean} */
    hasLocaleSelect() {
        return false
    }

    /** @returns {void} */
    setStatus() {}

    /** @returns {void} */
    setVersion() {}

    /**
     * @param {any} snapshot Rendered app state.
     * @returns {void}
     */
    render(snapshot) {
        this.snapshots.push(snapshot)
    }

    /**
     * @param {string} documentId Selected document id.
     * @returns {void}
     */
    chooseDocument(documentId) {
        this.#documentSelectionCallback?.(documentId)
    }
}

/**
 * Parser double with a resolved first parse and controlled deferred parse.
 */
class DeferredBatchParser {
    /** @type {string[][]} */
    calls = []

    /** @type {(() => void) | null} */
    #resolveDeferred = null

    /** @type {Promise<void>} */
    #deferredSettled

    constructor() {
        this.#deferredSettled = new Promise((resolve) => {
            this.#resolveDeferred = resolve
        })
    }

    /**
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Parser entries.
     * @returns {Promise<object>}
     */
    async parseEntries(entries) {
        const names = entries.map((entry) => entry.name)
        this.calls.push(names)

        if (this.calls.length === 1) {
            return {
                documents: [
                    createSchematicDocument('Schematics/Target.SchDoc')
                ],
                assets: []
            }
        }

        await this.#deferredSettled
        return {
            documents: [
                createSchematicDocument('Schematics/Other.SchDoc'),
                createPcbDocument('PCB/Main.PcbDoc')
            ],
            assets: []
        }
    }

    /**
     * Resolves the deferred background parser response.
     * @returns {Promise<void>}
     */
    async resolveDeferred() {
        this.#resolveDeferred?.()
        await this.#deferredSettled
        await new Promise((resolve) => setTimeout(resolve, 0))
    }
}

/**
 * Parser double that returns a fixed batch result.
 */
class StaticBatchParser {
    /** @type {object} */
    #result

    /** @type {string[][]} */
    calls = []

    /**
     * @param {object} result Parser result.
     */
    constructor(result) {
        this.#result = result
    }

    /**
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Parser entries.
     * @returns {object}
     */
    parseEntries(entries) {
        this.calls.push(entries.map((entry) => entry.name))
        return this.#result
    }
}

/**
 * Parser double that returns one configured result per parse call.
 */
class SequencedBatchParser {
    /** @type {object[]} */
    #results

    /** @type {string[][]} */
    calls = []

    /**
     * @param {object[]} results Parser results in call order.
     */
    constructor(results) {
        this.#results = results
    }

    /**
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Parser entries.
     * @returns {object}
     */
    parseEntries(entries) {
        this.calls.push(entries.map((entry) => entry.name))
        return this.#results[this.calls.length - 1]
    }
}

/**
 * Analytics fake that accepts emitted events.
 */
class RecordingAnalytics {
    /** @returns {void} */
    track() {}
}

/**
 * Builds a normalized schematic document model stub.
 * @param {string} fileName Source file name.
 * @returns {object}
 */
function createSchematicDocument(fileName) {
    return {
        fileName,
        kind: 'schematic',
        diagnostics: [],
        summary: { title: fileName, componentCount: 1 },
        schematic: {
            sheet: { width: 200, height: 100 },
            lines: [],
            texts: [],
            components: [],
            pins: []
        },
        bom: []
    }
}

/**
 * Builds a normalized PCB document model stub.
 * @param {string} fileName Source file name.
 * @returns {object}
 */
function createPcbDocument(fileName) {
    return {
        fileName,
        kind: 'pcb',
        diagnostics: [],
        summary: { title: fileName, componentCount: 1 },
        pcb: {
            boardOutline: { minX: 0, minY: 0, widthMil: 100, heightMil: 50 },
            layers: [],
            components: []
        },
        bom: []
    }
}

/**
 * Builds a normalized Altium project document model stub.
 * @param {string} fileName Source file name.
 * @returns {object}
 */
function createProjectDocument(fileName) {
    const documentModel = [
        {
            type: 'source_file',
            source_file_id: 'project-source'
        }
    ]

    return Object.assign(documentModel, {
        fileName,
        kind: 'project',
        fileType: 'PrjPcb',
        diagnostics: [],
        summary: { title: fileName, documentCount: 1 },
        project: {},
        bom: []
    })
}

/**
 * Builds one fake parser entry.
 * @param {string} name Entry name.
 * @returns {{ name: string, buffer: ArrayBuffer }}
 */
function createEntry(name) {
    return { name, buffer: new ArrayBuffer(8) }
}

/**
 * Opens a Git project without a named document. Hold the other view's files
 * until the test supplies their HTTP status.
 * @param {import('node:test').TestContext} t Test context.
 * @param {'schematic' | 'pcb'} preferredView Initial view from the link.
 * @returns {Promise<{ state: AppState, view: FakeView, finishDownload: (status?: number) => Promise<void> }>}
 */
async function openGitProject(t, preferredView) {
    const state = new AppState()
    const view = new FakeView()
    const boardFirst = preferredView === 'pcb'
    let releaseFiles
    const pendingStatus = new Promise((resolve) => {
        releaseFiles = resolve
    })
    const requests = []
    const expectedFiles = ['A.SchDoc', 'B.SchDoc', 'Main.PcbDoc']
    const jobs = new Set()
    const controller = new AppController({
        state,
        view,
        activity: {
            /** @param {string} key Activity in the viewer toolbar. */
            start(key) {
                jobs.add(key)
                return { update() {}, finish: () => jobs.delete(key) }
            }
        },
        parser: {
            /** @param {{ name: string }[]} entries Files received so far. */
            parseEntries(entries) {
                return {
                    documents: entries
                        .filter(({ name }) => !name.endsWith('.PrjPcb'))
                        .map(({ name }) =>
                            name.endsWith('.SchDoc')
                                ? createSchematicDocument(name)
                                : createPcbDocument(name)
                        )
                }
            }
        },
        analytics: new RecordingAnalytics(),
        startupSource: StartupSourceResolver.resolve(
            `https://example.test/?url=https://github.com/acme/demo/tree/main&view=${preferredView}`
        ),
        /** @param {string} url Requested GitHub resource. */
        async fetcher(url) {
            if (url.endsWith('/rate_limit')) {
                return Response.json({ rate: { remaining: 10 } })
            }
            if (url.endsWith('/contents?ref=main')) {
                return Response.json([
                    {
                        type: 'file',
                        name: 'Demo.PrjPcb',
                        download_url:
                            'https://raw.githubusercontent.com/acme/demo/main/Demo.PrjPcb'
                    }
                ])
            }
            if (url.endsWith('/Demo.PrjPcb')) {
                return new Response(
                    'DocumentPath=Main.PcbDoc\nDocumentPath=A.SchDoc\nDocumentPath=B.SchDoc\n'
                )
            }
            const name = url.split('/').at(-1)
            if (expectedFiles.includes(name)) {
                requests.push(name)
                const isBoard = name.endsWith('.PcbDoc')
                const status =
                    isBoard === boardFirst ? 200 : await pendingStatus
                return new Response(isBoard ? 'board' : 'sheet', { status })
            }
            return new Response(null, { status: 404 })
        }
    })
    const original = globalThis.requestIdleCallback
    let whenIdle
    globalThis.requestIdleCallback = (callback) => (whenIdle = callback)
    t.after(() => {
        if (original === undefined) delete globalThis.requestIdleCallback
        else globalThis.requestIdleCallback = original
        controller.dispose()
        releaseFiles(200)
    })

    const ready = controller.init()
    // Let all in-memory responses settle while the other view stays pending.
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual([...requests].sort(), expectedFiles)
    assert.deepEqual(
        state
            .getSnapshot()
            .documents.map((entry) => entry.documentModel.fileName),
        boardFirst ? ['Main.PcbDoc'] : ['A.SchDoc', 'B.SchDoc']
    )
    await ready
    assert.deepEqual([...jobs], ['progress.projectFiles'])
    const background = whenIdle()
    return {
        state,
        view,
        /** @param {number} [status] HTTP status of the held responses. */
        async finishDownload(status = 200) {
            releaseFiles(status)
            await background
            assert.deepEqual([...requests].sort(), expectedFiles)
            assert.equal(jobs.size, 0)
        }
    }
}

test('a schematic link opens the sheets first and keeps the selected sheet when the board arrives', async (t) => {
    const { state, view, finishDownload } = await openGitProject(t, 'schematic')
    const first = state.getSnapshot()
    assert.equal(first.activeView, 'schematic')
    assert.equal(first.activeFileName, 'A.SchDoc')
    view.chooseDocument(first.documents[1].id)
    assert.equal(state.getSnapshot().activeFileName, 'B.SchDoc')

    await finishDownload()
    const after = state.getSnapshot()
    assert.equal(after.activeView, 'schematic')
    assert.equal(after.activeDocumentId, first.documents[1].id)
    assert.deepEqual(
        after.documents.map((entry) => entry.documentModel.fileName),
        ['A.SchDoc', 'B.SchDoc', 'Main.PcbDoc']
    )
    assert.equal(after.documents[2].opening, first.documents[0].opening)
    view.chooseView('pcb')
    assert.equal(state.getSnapshot().activeFileName, 'Main.PcbDoc')
})

test('a failed background board download reports the error over the open sheets', async (t) => {
    const { state, finishDownload } = await openGitProject(t, 'schematic')
    await finishDownload(503)
    const after = state.getSnapshot()
    assert.equal(after.activeFileName, 'A.SchDoc')
    assert.equal(after.documents.length, 2)
    assert.equal(after.parseStatus, 'error')
    assert.match(after.statusMessage, /HTTP 503/)
})

test('a board that finishes downloading after going home cannot reopen the project', async (t) => {
    const { state, view, finishDownload } = await openGitProject(t, 'schematic')
    view.goHome()
    await finishDownload()
    assert.equal(state.getSnapshot().parseStatus, 'idle')
    assert.deepEqual(state.getSnapshot().documents, [])
})

test('a PCB link shows the board while sheets download and keeps it selected when they arrive', async (t) => {
    const { state, view, finishDownload } = await openGitProject(t, 'pcb')
    const first = state.getSnapshot()
    assert.equal(first.activeView, 'pcb')
    assert.equal(first.activeFileName, 'Main.PcbDoc')

    await finishDownload()
    const after = state.getSnapshot()
    assert.equal(after.activeView, 'pcb')
    assert.equal(after.activeDocumentId, first.activeDocumentId)
    assert.deepEqual(
        after.documents.map((entry) => entry.documentModel.fileName),
        ['Main.PcbDoc', 'A.SchDoc', 'B.SchDoc']
    )
    for (const sheet of after.documents.slice(1)) {
        assert.equal(sheet.opening, first.documents[0].opening)
    }
    view.chooseView('schematic')
    assert.equal(state.getSnapshot().activeFileName, 'A.SchDoc')
})

test('a failed background sheet download leaves the board open', async (t) => {
    const { state, finishDownload } = await openGitProject(t, 'pcb')
    await finishDownload(503)
    const after = state.getSnapshot()
    assert.equal(after.activeView, 'pcb')
    assert.equal(after.activeFileName, 'Main.PcbDoc')
    assert.equal(after.documents.length, 1)
    assert.equal(after.parseStatus, 'error')
    assert.match(after.statusMessage, /HTTP 503/)
})

test('AppController prioritizes startup GitHub document parsing and defers background project parsing until idle', async () => {
    const state = new AppState()
    const view = new FakeView()
    const parser = new DeferredBatchParser()
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    const idleCallbacks = []
    const controller = new AppController({
        state,
        view,
        parser,
        analytics: new RecordingAnalytics(),
        githubSourceLoader: {
            async loadUrl() {
                return {
                    sourceType: 'github',
                    formatFamily: 'altium',
                    boardUrl:
                        'https://raw.githubusercontent.com/a/b/main/PCB/Main.PcbDoc',
                    entries: [
                        createEntry('Demo.PrjPcb'),
                        createEntry('Schematics/Other.SchDoc'),
                        createEntry('Schematics/Target.SchDoc'),
                        createEntry('PCB/Main.PcbDoc')
                    ]
                }
            }
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/a/b/tree/main/hardware',
            view: 'schematic',
            document: 'Schematics/Target.SchDoc'
        }
    })

    try {
        globalThis.requestIdleCallback = (callback) => {
            idleCallbacks.push(callback)
            return idleCallbacks.length
        }

        await controller.init()
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }

    let snapshot = state.getSnapshot()
    assert.deepEqual(parser.calls[0], [
        'Demo.PrjPcb',
        'Schematics/Target.SchDoc'
    ])
    assert.equal(parser.calls.length, 1)
    assert.equal(idleCallbacks.length, 1)
    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.activeFileName, 'Schematics/Target.SchDoc')
    assert.equal(snapshot.activeView, 'schematic')

    idleCallbacks[0]({
        didTimeout: false,
        timeRemaining: () => 50
    })
    await new Promise((resolve) => setTimeout(resolve, 0))

    assert.deepEqual(parser.calls[1], [
        'Demo.PrjPcb',
        'Schematics/Other.SchDoc',
        'PCB/Main.PcbDoc'
    ])

    await parser.resolveDeferred()

    snapshot = state.getSnapshot()
    assert.deepEqual(
        snapshot.documents.map((entry) => entry.documentModel.fileName),
        [
            'Schematics/Target.SchDoc',
            'Schematics/Other.SchDoc',
            'PCB/Main.PcbDoc'
        ]
    )
    assert.equal(snapshot.activeFileName, 'Schematics/Target.SchDoc')
})

test('AppController consumes progressive GitHub project entries after first render', async () => {
    const state = new AppState()
    const parser = new SequencedBatchParser([
        {
            documents: [createPcbDocument('PCB/Target.PcbDoc')],
            assets: []
        },
        {
            documents: [createSchematicDocument('Schematics/Other.SchDoc')],
            assets: []
        }
    ])
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    const idleCallbacks = []
    const controller = new AppController({
        state,
        view: new FakeView(),
        parser,
        analytics: new RecordingAnalytics(),
        githubSourceLoader: {
            async loadUrl() {
                return {
                    sourceType: 'github',
                    formatFamily: 'altium',
                    entries: [
                        createEntry('Demo.PrjPcb'),
                        createEntry('PCB/Target.PcbDoc')
                    ],
                    deferredSource: Promise.resolve({
                        entries: [
                            createEntry('Demo.PrjPcb'),
                            createEntry('Schematics/Other.SchDoc')
                        ],
                        assets: [],
                        modelReferences: [],
                        includeDeferredAssets: true
                    })
                }
            }
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/a/b/tree/main/hardware',
            view: 'pcb',
            document: 'PCB/Target.PcbDoc'
        }
    })

    try {
        globalThis.requestIdleCallback = (callback) => {
            idleCallbacks.push(callback)
            return idleCallbacks.length
        }
        await controller.init()

        assert.deepEqual(parser.calls[0], ['Demo.PrjPcb', 'PCB/Target.PcbDoc'])
        assert.equal(idleCallbacks.length, 1)

        await idleCallbacks[0]({
            didTimeout: false,
            timeRemaining: () => 50
        })
        await new Promise((resolve) => setTimeout(resolve, 0))
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }

    assert.deepEqual(parser.calls[1], [
        'Demo.PrjPcb',
        'Schematics/Other.SchDoc'
    ])
    assert.equal(state.getSnapshot().documents.length, 2)
    assert.equal(state.getSnapshot().activeFileName, 'PCB/Target.PcbDoc')
})

test('AppController retains progressive assets without additional documents', async () => {
    const state = new AppState()
    const parser = new SequencedBatchParser([
        {
            documents: [createPcbDocument('PCB/Target.PcbDoc')],
            assets: []
        },
        {
            documents: [],
            assets: []
        }
    ])
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    const idleCallbacks = []
    const controller = new AppController({
        state,
        view: new FakeView(),
        parser,
        analytics: new RecordingAnalytics(),
        githubSourceLoader: {
            async loadUrl() {
                return {
                    sourceType: 'github',
                    formatFamily: 'altium',
                    entries: [
                        createEntry('Demo.PrjPcb'),
                        createEntry('PCB/Target.PcbDoc')
                    ],
                    deferredSource: Promise.resolve({
                        entries: [createEntry('Demo.PrjPcb')],
                        assets: [
                            {
                                name: 'body.step',
                                relativePath: 'parts/body.step',
                                data: new Uint8Array([1, 2, 3]),
                                format: 'step'
                            }
                        ],
                        modelReferences: [],
                        includeDeferredAssets: true
                    })
                }
            }
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/a/b/tree/main/hardware',
            view: 'pcb',
            document: 'PCB/Target.PcbDoc'
        }
    })

    try {
        globalThis.requestIdleCallback = (callback) => {
            idleCallbacks.push(callback)
            return idleCallbacks.length
        }
        await controller.init()
        await idleCallbacks[0]({
            didTimeout: false,
            timeRemaining: () => 50
        })
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }

    const snapshot = state.getSnapshot()

    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.activeFileName, 'PCB/Target.PcbDoc')
    assert.equal(snapshot.sessionAssets.length, 1)
    assert.equal(snapshot.sessionAssets[0].relativePath, 'parts/body.step')
})

test('AppController links deferred GitHub models without re-appending source assets', async () => {
    const state = new AppState()
    const initialDocument = createPcbDocument('Target.kicad_pcb')
    const deferredDocument = createPcbDocument('Other.kicad_pcb')
    initialDocument.pcb.components = [{ designator: 'U1' }]
    deferredDocument.pcb.components = [{ designator: 'U2' }]
    const parser = new SequencedBatchParser([
        { documents: [initialDocument], assets: [] },
        { documents: [deferredDocument], assets: [] }
    ])
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    const idleCallbacks = []
    let assetReadCount = 0
    const source = {
        sourceType: 'github',
        formatFamily: 'kicad',
        boardUrl: 'https://raw.githubusercontent.com/a/b/main/Target.kicad_pcb',
        entries: [
            createEntry('Demo.kicad_pro'),
            createEntry('Target.kicad_pcb'),
            createEntry('Other.kicad_pcb')
        ],
        modelReferences: [
            {
                designator: 'U1',
                modelName: 'body.step',
                modelPath: '${KIPRJMOD}/parts/body.step'
            },
            {
                designator: 'U2',
                modelName: 'body.step',
                modelPath: '${KIPRJMOD}/parts/body.step'
            }
        ],
        /**
         * Returns source-wide assets while recording linker reads.
         * @returns {object[]}
         */
        get assets() {
            assetReadCount += 1
            return [
                {
                    name: 'body.step',
                    relativePath: 'parts/body.step',
                    data: new Uint8Array([1, 2, 3]),
                    format: 'step'
                }
            ]
        }
    }
    const controller = new AppController({
        state,
        view: new FakeView(),
        parser,
        analytics: new RecordingAnalytics(),
        githubSourceLoader: {
            async loadUrl() {
                return source
            }
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/a/b/tree/main/hardware',
            view: '3d',
            document: 'Target.kicad_pcb'
        }
    })

    try {
        globalThis.requestIdleCallback = (callback) => {
            idleCallbacks.push(callback)
            return idleCallbacks.length
        }

        await controller.init()
        assert.equal(assetReadCount, 1)
        assert.equal(state.getSnapshot().sessionAssets.length, 1)

        await idleCallbacks[0]({
            didTimeout: false,
            timeRemaining: () => 50
        })
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }

    const deferredComponent = state
        .getSnapshot()
        .documents.find(
            (entry) => entry.documentModel.fileName === 'Other.kicad_pcb'
        )?.documentModel.pcb.components[0]

    assert.equal(assetReadCount, 1)
    assert.equal(deferredComponent.modelName, 'body.step')
    assert.equal(deferredComponent.modelPath, '${KIPRJMOD}/parts/body.step')
})

test('AppController ignores non-renderable project document selections in 3D view', async () => {
    const state = new AppState()
    const view = new FakeView()
    const parser = new StaticBatchParser({
        documents: [
            createProjectDocument('Demo.PrjPcb'),
            createPcbDocument('PCB/Main.PcbDoc')
        ],
        assets: []
    })
    const controller = new AppController({
        state,
        view,
        parser,
        analytics: new RecordingAnalytics(),
        githubSourceLoader: {
            async loadUrl() {
                return {
                    sourceType: 'github',
                    formatFamily: 'altium',
                    boardUrl:
                        'https://raw.githubusercontent.com/a/b/main/PCB/Main.PcbDoc',
                    entries: [
                        createEntry('Demo.PrjPcb'),
                        createEntry('PCB/Main.PcbDoc')
                    ]
                }
            }
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/a/b/tree/main/hardware',
            view: '3d'
        }
    })

    await controller.init()

    const projectId = state
        .getSnapshot()
        .documents.find(
            (entry) => entry.documentModel.fileName === 'Demo.PrjPcb'
        )?.id

    assert.equal(state.getSnapshot().activeFileName, 'PCB/Main.PcbDoc')

    view.chooseDocument(projectId)

    assert.equal(state.getSnapshot().activeFileName, 'PCB/Main.PcbDoc')
    assert.equal(state.getSnapshot().activeView, '3d')
})
