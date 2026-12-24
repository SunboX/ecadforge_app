import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene3dPreloadScheduler } from '../../src/ui/Scene3dPreloadScheduler.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/** Page whose timers and idle moments run on demand. */
class FakeWindow {
    /** @type {{ run: () => void, delay: number }[]} */
    timers = []

    /** @type {{ run: () => void, options: object }[]} */
    idle = []

    /** @type {{ url: string, options: object }[]} */
    requests = []

    /** @type {() => Promise<{ ok: boolean }>} Answers the next requests. */
    answer = async () => ({ ok: true })

    /**
     * @param {{ saveData?: boolean, hasIdleCallback?: boolean }} [options] Kind of browser.
     */
    constructor({ saveData, hasIdleCallback = true } = {}) {
        this.navigator =
            saveData === undefined ? {} : { connection: { saveData } }
        if (hasIdleCallback) {
            this.requestIdleCallback = (run, options) =>
                this.idle.push({ run, options })
        }
    }

    /**
     * @param {() => void} run Callback.
     * @param {number} delay Delay in milliseconds.
     * @returns {number}
     */
    setTimeout(run, delay) {
        return this.timers.push({ run, delay })
    }

    /**
     * @param {string} url Address.
     * @param {object} options Request options.
     * @returns {Promise<{ ok: boolean }>}
     */
    fetch(url, options) {
        this.requests.push({ url, options })
        return this.answer()
    }
}

/** Entry module of a made-up release. */
const ENTRY = 'https://app.example/releases/1/main.mjs'

/** @returns {Promise<void>} Resolves after the waiting reactions. */
const settle = () => new Promise((resolve) => setImmediate(resolve))

test('the 3D view loads once, in an idle moment after the board', async () => {
    const page = new FakeWindow()
    let loads = 0
    const scheduler = new Scene3dPreloadScheduler(
        async () => {
            loads += 1
        },
        ENTRY,
        page
    )

    scheduler.schedule()
    scheduler.schedule()
    assert.equal(page.timers.length, 1)
    assert.ok(page.timers[0].delay >= 1000)

    page.timers[0].run()
    assert.equal(loads, 0)
    assert.equal(page.idle.length, 1)
    assert.ok(page.idle[0].options.timeout > 0)

    page.idle[0].run()
    await settle()
    scheduler.schedule()
    assert.equal(loads, 1)
    assert.equal(page.timers.length, 1)
})

test('browsers without idle moments load the 3D view after the pause', async () => {
    const page = new FakeWindow({ hasIdleCallback: false })
    let loads = 0
    new Scene3dPreloadScheduler(
        async () => {
            loads += 1
        },
        ENTRY,
        page
    ).schedule()

    page.timers[0].run()
    await settle()

    assert.equal(loads, 1)
})

test('nothing is loaded ahead when somebody saves data', () => {
    const saving = new FakeWindow({ saveData: true })
    const normal = new FakeWindow({ saveData: false })
    const load = async () => {}

    new Scene3dPreloadScheduler(load, ENTRY, saving).schedule()
    new Scene3dPreloadScheduler(load, ENTRY, normal).schedule()
    new Scene3dPreloadScheduler(undefined, ENTRY, saving).schedule()

    assert.equal(saving.timers.length, 0)
    assert.equal(normal.timers.length, 1)
})

test('the next board tries again after a failure', async () => {
    const page = new FakeWindow({ hasIdleCallback: false })
    let loads = 0
    const scheduler = new Scene3dPreloadScheduler(
        async () => {
            loads += 1
            if (loads === 1) throw new Error('no connection')
        },
        ENTRY,
        page
    )

    scheduler.schedule()
    page.timers[0].run()
    await settle()
    scheduler.schedule()
    assert.equal(page.timers.length, 2)
    page.timers[1].run()
    await settle()
    scheduler.schedule()

    assert.equal(loads, 2)
    assert.equal(page.timers.length, 2)
})

test('nothing is loaded ahead before the server answers', async () => {
    const page = new FakeWindow({ hasIdleCallback: false })
    let loads = 0
    const scheduler = new Scene3dPreloadScheduler(
        async () => {
            loads += 1
        },
        ENTRY,
        page
    )
    const openBoard = async () => {
        scheduler.schedule()
        page.timers.at(-1).run()
        await settle()
        return loads
    }

    page.navigator.onLine = false
    assert.equal(await openBoard(), 0)
    assert.equal(page.requests.length, 0)

    page.navigator.onLine = true
    page.answer = () => Promise.reject(new TypeError('no connection'))
    assert.equal(await openBoard(), 0)
    page.answer = async () => ({ ok: false })
    assert.equal(await openBoard(), 0)

    page.answer = async () => ({ ok: true })
    assert.equal(await openBoard(), 1)
    assert.equal(page.timers.length, 4)
    assert.deepEqual(
        page.requests,
        Array.from({ length: 3 }, () => ({
            url: ENTRY,
            options: { method: 'HEAD', cache: 'no-store' }
        }))
    )
})

test('somebody about to open the 3D view waits for no idle moment', async () => {
    const page = new FakeWindow()
    const scheduler = new Scene3dPreloadScheduler(async () => {}, ENTRY, page)

    scheduler.schedule()
    assert.equal(await scheduler.mayLoad(), true)
    assert.equal(page.requests.length, 1)

    page.answer = () => Promise.reject(new TypeError('no connection'))
    assert.equal(await scheduler.mayLoad(), false)
    page.answer = async () => ({ ok: true })
    page.timers[0].run()
    page.idle[0].run()
    await settle()
    page.navigator.onLine = false
    // What is loaded needs no connection.
    assert.equal(await scheduler.mayLoad(), true)
    assert.equal(page.requests.length, 3)
})

test('nobody who saves data loads the 3D view before it opens', async () => {
    const page = new FakeWindow({ saveData: true })
    const load = async () => {}

    assert.equal(
        await new Scene3dPreloadScheduler(load, ENTRY, page).mayLoad(),
        false
    )
    assert.equal(
        await new Scene3dPreloadScheduler(undefined, ENTRY).mayLoad(),
        false
    )
    assert.equal(page.requests.length, 0)
})

test('AppView loads the 3D view ahead for boards, not for sheets', async (t) => {
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': FakeViewerPage.BOARD,
        'made/sheet.kicad_sch': FakeViewerPage.SHEET
    })
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let loads = 0
    const createScene3dController = Object.assign(
        () => assert.fail('The 3D view must not open.'),
        {
            preload: async () => {
                loads += 1
            }
        }
    )
    const viewer = new FakeViewerPage(
        documents,
        { activeView: 'schematic' },
        { createScene3dController }
    )

    viewer.show({ activeDocumentId: 'document-1' })
    t.mock.timers.tick(20000)
    assert.equal(loads, 0)

    viewer.show({ activeDocumentId: 'document-0', activeView: 'pcb' })
    assert.equal(loads, 0)
    t.mock.timers.tick(20000)
    await settle()
    assert.equal(loads, 1)

    viewer.show({ activeDocumentId: 'document-1', activeView: 'schematic' })
    viewer.show({ activeDocumentId: 'document-0', activeView: 'pcb' })
    t.mock.timers.tick(20000)
    await settle()
    assert.equal(loads, 1)
})

test('AppView prepares the scene of a view that is still closed', async (t) => {
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': FakeViewerPage.BOARD
    })
    const { documentModel } = documents[0]
    const requests = []
    const createScene3dController = Object.assign(
        () => ({ dispose: () => {} }),
        {
            preload: async () => {},
            prepareScene: async (...request) => {
                requests.push(request)
                throw new Error('no worker')
            }
        }
    )
    const viewer = new FakeViewerPage(
        documents,
        { activeView: 'pcb' },
        { createScene3dController }
    )
    const files = [{ name: 'made.wrl' }]

    viewer.show({ activeDocumentId: 'document-0', activeView: 'pcb' })
    const { navigator } = Object.getOwnPropertyDescriptors(globalThis)
    const setNavigator = (descriptor) =>
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            ...descriptor
        })
    t.after(() => setNavigator(navigator || { value: undefined }))
    setNavigator({ value: { onLine: false } })
    await viewer.view.prepareScene3d({ documentModel, sessionAssets: files })
    assert.equal(requests.length, 0)

    setNavigator({ value: { onLine: true } })
    await viewer.view.prepareScene3d({ documentModel, sessionAssets: files })
    assert.deepEqual(requests, [[documentModel, { sessionAssets: files }]])

    // The view opens before the app knows whether there is a connection.
    const prepared = viewer.view.prepareScene3d({ documentModel })
    viewer.show({ activeDocumentId: 'document-0', activeView: '3d' })
    await prepared
    assert.equal(requests.length, 1)
})
