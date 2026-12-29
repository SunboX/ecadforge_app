import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene3dControllerFactory } from '../src/Scene3dControllerFactory.mjs'
import { FakeViewerPage } from './helpers/FakeViewerPage.mjs'

/**
 * Minimal browser worker for lazy 3D factory tests.
 */
class FakeSceneWorker {
    #listeners

    /** @type {string[]} */
    static startedUrls = []

    static postedSessionAssets = []

    /** @type {any} */
    static postedDocument = null

    /** @type {number} */
    static sceneRequests = 0

    /**
     * Creates a fake worker.
     * @param {URL | string} url Address of the worker module.
     */
    constructor(url) {
        FakeSceneWorker.startedUrls.push(String(url))
        this.#listeners = new Map()
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Event listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, listener)
    }

    /**
     * @param {{ requestId?: string, sessionAssets?: object[] }} message Worker request.
     * @returns {void}
     */
    postMessage(message) {
        if (message.type === 'scene3d:prepare') FakeSceneWorker.sceneRequests++
        FakeSceneWorker.postedDocument = message.documentModel
        FakeSceneWorker.postedSessionAssets = Array.isArray(
            message.sessionAssets
        )
            ? message.sessionAssets
            : []

        queueMicrotask(() => {
            this.#listeners.get('message')?.({
                data: {
                    type: 'scene3d:success',
                    requestId: message.requestId,
                    sceneDescription: {
                        components: [],
                        externalPlacements: []
                    }
                }
            })
        })
    }

    /**
     * @returns {void}
     */
    terminate() {}
}

/**
 * Creates a minimal viewport accepted by the controller.
 * @returns {object}
 */
function createViewport() {
    return {
        closest: () => ({
            querySelector: () => null,
            querySelectorAll: () => []
        })
    }
}

/**
 * Creates a minimal KiCad document with one project-relative missing model.
 * @returns {object}
 */
function createKicadDocument() {
    return {
        kind: 'pcb',
        metadata: { sourceFormat: 'kicad' },
        pcb: {
            components: [
                {
                    designator: 'J3',
                    pattern: 'LOCAL_LIB:USB_CONNECTOR_FAKE',
                    modelPath: '10103594.stp'
                }
            ]
        }
    }
}

/**
 * Waits until an assertion succeeds or the timeout expires.
 * @param {() => void} assertion Assertion callback.
 * @returns {Promise<void>}
 */
async function waitForAssertion(assertion) {
    let lastError = null
    for (let attempt = 0; attempt < 20; attempt += 1) {
        try {
            assertion()
            return
        } catch (error) {
            lastError = error
            await new Promise((resolve) => {
                setTimeout(resolve, 25)
            })
        }
    }

    throw lastError
}

/**
 * Installs the browser globals needed by the lazy scene factory.
 * @param {(url: string, options?: object) => Promise<Response>} fetcher Fetch implementation.
 * @returns {() => void}
 */
function installBrowserGlobals(fetcher) {
    const previous = {
        document: globalThis.document,
        fetch: globalThis.fetch,
        HTMLElement: globalThis.HTMLElement,
        location: globalThis.location,
        window: globalThis.window,
        Worker: globalThis.Worker
    }

    const location = new URL('http://localhost:3000/view?view=3d')
    globalThis.location = location
    globalThis.window = {
        location,
        navigator: { language: 'en' }
    }
    globalThis.document = {
        createElement: () => ({
            click: () => {},
            remove: () => {}
        }),
        body: {
            appendChild: () => {}
        }
    }
    globalThis.HTMLElement = class {}
    globalThis.Worker = FakeSceneWorker
    globalThis.fetch = fetcher

    return () => {
        globalThis.document = previous.document
        globalThis.fetch = previous.fetch
        globalThis.HTMLElement = previous.HTMLElement
        globalThis.location = previous.location
        globalThis.window = previous.window
        globalThis.Worker = previous.Worker
    }
}

test('Scene3dControllerFactory resolves project-relative KiCad models through the app proxy', async () => {
    const requestedUrls = []
    const resolvedAssetReports = []
    const documentModel = createKicadDocument()
    FakeSceneWorker.postedSessionAssets = []
    const restore = installBrowserGlobals(async (url) => {
        requestedUrls.push(String(url))

        if (String(url).includes('/api/component-source/search?')) {
            return Response.json({
                results: [{ id: 'connector-a', name: 'Connector A' }]
            })
        }

        if (
            String(url).endsWith('/api/component-source/components/connector-a')
        ) {
            return Response.json({
                id: 'connector-a',
                models: [
                    {
                        name: 'connector.step',
                        format: 'step',
                        sourceUrl: 'models/connector.step'
                    }
                ]
            })
        }

        if (
            String(url).endsWith('/api/component-source/models/connector.step')
        ) {
            return new Response('ISO-10303-21;')
        }

        return new Response('missing', { status: 404 })
    })

    try {
        const createController = Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test'
        )

        createController(createViewport(), documentModel, {
            autoSearchMissingModels: true,
            onSessionAssetsResolved: (change) => {
                resolvedAssetReports.push(change)
            },
            createRuntime: () => ({ whenReady: async () => {} }),
            setLoadingVisible: () => {}
        })

        await waitForAssertion(() => {
            assert.equal(FakeSceneWorker.postedSessionAssets.length, 1)
        })
    } finally {
        restore()
    }

    assert.deepEqual(requestedUrls, [
        'http://localhost:3000/api/component-source/search?q=10103594&limit=1',
        'http://localhost:3000/api/component-source/components/connector-a',
        'http://localhost:3000/api/component-source/models/connector.step'
    ])
    assert.equal(FakeSceneWorker.postedSessionAssets[0].name, '10103594.stp')
    assert.equal(
        FakeSceneWorker.postedSessionAssets[0].relativePath,
        '10103594.stp'
    )
    assert.equal(resolvedAssetReports.length, 1)
    assert.equal(
        resolvedAssetReports[0].sessionAssets[0].relativePath,
        '10103594.stp'
    )
    assert.equal(resolvedAssetReports[0].documentModel, documentModel)
})

test('Scene3dControllerFactory filters scoped assets when model search is disabled', async () => {
    const documentModel = createKicadDocument()
    const resolutionCalls = []
    const localAsset = {
        name: 'Local.step',
        relativePath: 'project/Local.step',
        file: new Uint8Array([1]),
        format: 'step',
        source: 'project'
    }
    const modelSearchService = {
        /**
         * Records disabled resolution and returns only the current assets.
         * @param {object} nextDocumentModel Prepared document.
         * @param {{ enabled?: boolean, sessionAssets?: object[] }} options Resolution options.
         * @returns {Promise<object[]>}
         */
        async resolveSessionAssets(nextDocumentModel, options) {
            resolutionCalls.push({ documentModel: nextDocumentModel, options })
            return [localAsset]
        }
    }
    FakeSceneWorker.postedSessionAssets = []
    const restore = installBrowserGlobals(async () =>
        Promise.resolve(new Response('missing', { status: 404 }))
    )

    try {
        const createController = Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test',
            { modelSearchService }
        )
        createController(createViewport(), documentModel, {
            autoSearchMissingModels: false,
            sessionAssets: [
                localAsset,
                {
                    name: 'Foreign.step',
                    relativePath: 'download/Foreign.step',
                    file: new Uint8Array([2]),
                    format: 'step',
                    source: 'model-search',
                    documentScope: Object.freeze({})
                }
            ],
            createRuntime: () => ({ whenReady: async () => {} }),
            setLoadingVisible: () => {}
        })

        await waitForAssertion(() => {
            assert.equal(resolutionCalls.length, 1)
        })
    } finally {
        restore()
    }

    assert.equal(resolutionCalls[0].documentModel, documentModel)
    assert.equal(resolutionCalls[0].options.enabled, false)
    assert.deepEqual(FakeSceneWorker.postedSessionAssets, [localAsset])
})

test('Scene3dControllerFactory sends only what the scene needs to the worker', async () => {
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/board.kicad_pcb': FakeViewerPage.BOARD
    })
    const reports = []
    const restore = installBrowserGlobals(async () =>
        Promise.resolve(new Response('missing', { status: 404 }))
    )

    try {
        Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test',
            {
                modelSearchService: {
                    resolveSessionAssets: async (document) => {
                        reports.push(document)
                        return []
                    }
                }
            }
        )(createViewport(), documentModel, {
            createRuntime: () => ({ whenReady: async () => {} }),
            setLoadingVisible: () => {}
        })
        await waitForAssertion(() => assert.equal(reports.length, 1))
        await waitForAssertion(() => assert.ok(FakeSceneWorker.postedDocument))
    } finally {
        restore()
    }

    const posted = FakeSceneWorker.postedDocument
    const rows = new Set(documentModel.model)
    assert.ok(posted.model.length > 0)
    for (const row of posted.model) {
        if (rows.has(row)) continue
        // Net labels are added to shallow copies of the original copper.
        const { selectionNetName, ...copper } = row
        assert.ok(selectionNetName)
        const id = copper.type + '_id'
        const source = documentModel.model.find(
            (item) => item.type === copper.type && item[id] === copper[id]
        )
        assert.deepEqual(copper, source)
        if (source.route) assert.equal(copper.route, source.route)
    }
    assert.ok(posted.model.length < rows.size)
    assert.deepEqual(posted.extensions, {})
    // All others keep the complete document.
    assert.equal(reports[0], documentModel)
})

test('Scene3dControllerFactory starts the worker of the first view ahead', async () => {
    const restore = installBrowserGlobals(async () =>
        Promise.resolve(new Response('missing', { status: 404 }))
    )
    FakeSceneWorker.startedUrls = []
    /** @returns {number} Workers started for scenes. */
    const sceneWorkers = () =>
        FakeSceneWorker.startedUrls.filter((url) =>
            url.endsWith('/workers/pcb-scene3d.worker.mjs?v=test')
        ).length
    let runtimes = 0
    const options = {
        createRuntime: () => {
            runtimes += 1
            return { whenReady: async () => {} }
        },
        setLoadingVisible: () => {}
    }

    try {
        const createController = Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test',
            { modelSearchService: null }
        )
        // Node.js has no Three.js at the address of the page, so the loading
        // fails after the workers started.
        await assert.rejects(createController.preload())
        await assert.rejects(createController.preload())
        assert.equal(sceneWorkers(), 1)

        createController(createViewport(), createKicadDocument(), options)
        await waitForAssertion(() => assert.equal(runtimes, 1))
        assert.equal(sceneWorkers(), 1)

        // The first view ends with its worker, so the next one starts another.
        createController(createViewport(), createKicadDocument(), options)
        await waitForAssertion(() => assert.equal(runtimes, 2))
        assert.equal(sceneWorkers(), 2)

        await createController.preload()
        assert.equal(sceneWorkers(), 2)
    } finally {
        restore()
    }
})

test('Scene3dControllerFactory opens a view with the scene prepared for it', async () => {
    const restore = installBrowserGlobals(async () =>
        Promise.resolve(new Response('missing', { status: 404 }))
    )
    FakeSceneWorker.sceneRequests = 0
    const documentModel = createKicadDocument()
    const scenes = []
    const options = {
        createRuntime: (_viewport, scene) => {
            scenes.push(scene)
            return { whenReady: async () => {} }
        },
        setLoadingVisible: () => {}
    }

    try {
        const createController = Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test',
            { modelSearchService: null }
        )
        await createController.prepareScene(documentModel, {
            autoSearchMissingModels: true
        })
        assert.equal(FakeSceneWorker.sceneRequests, 0)
        await createController.prepareScene(documentModel)
        await createController.prepareScene(documentModel)
        assert.equal(FakeSceneWorker.sceneRequests, 1)

        createController(createViewport(), documentModel, options)
        await waitForAssertion(() => assert.equal(scenes.length, 1))
        assert.equal(FakeSceneWorker.sceneRequests, 1)

        // Each view owns its scene.
        createController(createViewport(), documentModel, options)
        await waitForAssertion(() => assert.equal(scenes.length, 2))
        assert.equal(FakeSceneWorker.sceneRequests, 2)
        assert.notEqual(scenes[0], scenes[1])
    } finally {
        restore()
    }
})

test('A view that opens while its modules load gets no second scene', async () => {
    const restore = installBrowserGlobals(async () =>
        Promise.resolve(new Response('missing', { status: 404 }))
    )
    FakeSceneWorker.sceneRequests = 0
    const documentModel = createKicadDocument()
    const scenes = []

    try {
        const createController = Scene3dControllerFactory.create(
            'http://localhost:3000/src/main.mjs',
            () => 'test',
            { modelSearchService: null }
        )
        const prepared = createController.prepareScene(documentModel)
        createController(createViewport(), documentModel, {
            createRuntime: (_viewport, scene) => {
                scenes.push(scene)
                return { whenReady: async () => {} }
            },
            setLoadingVisible: () => {}
        })
        await prepared
        await waitForAssertion(() => assert.equal(scenes.length, 1))

        assert.equal(FakeSceneWorker.sceneRequests, 1)
    } finally {
        restore()
    }
})
