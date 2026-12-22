import assert from 'node:assert/strict'
import test from 'node:test'
import { AppVersionWatcher } from '../src/AppVersionWatcher.mjs'

const LOADED = '1.1.103'
const NEWER = '1.1.104'
const PAGE_URL = 'http://localhost:3000/?view=pcb'
const RELOAD_URL = PAGE_URL + '&reload=' + NEWER
const OPEN_FILE = { id: 'made', documentModel: {} }

/**
 * Builds a watcher on a page that records what happens to it.
 * @param {{ serverVersion?: string, documents?: object[], parseStatus?: string, pageUrl?: string }} [initial] State of the server, the app, and the page.
 * @returns {{ page: object, watcher: AppVersionWatcher }}
 */
function createPage(initial = {}) {
    const page = {
        serverVersion: NEWER,
        documents: [],
        parseStatus: 'ready',
        pageUrl: PAGE_URL,
        questions: 0,
        opened: [],
        refreshing: 0,
        version: '',
        update: null,
        ...initial
    }
    const watcher = new AppVersionWatcher(LOADED, {
        loadServerVersion: async () => {
            page.questions += 1
            if (page.serverVersion instanceof Error) throw page.serverVersion
            return page.serverVersion
        },
        getSnapshot: () => page,
        showVersion: (version) => (page.version = version),
        showRefreshing: () => (page.refreshing += 1),
        showUpdate: (isAvailable) => (page.update = isAvailable),
        getPageUrl: () => page.pageUrl,
        openPage: (url) => page.opened.push(url)
    })
    return { page, watcher }
}

test('an idle page loads the new version once', async () => {
    const { page, watcher } = createPage()

    await watcher.check()
    await watcher.check()

    assert.deepEqual(page.opened, [RELOAD_URL])
    assert.equal(page.refreshing, 1)
    assert.equal(page.questions, 1)
})

test('a page with open files stays and offers the new version', async () => {
    const { page, watcher } = createPage({ documents: [OPEN_FILE] })

    await watcher.check()
    await watcher.check()

    assert.deepEqual(page.opened, [])
    assert.equal(page.refreshing, 0)
    assert.equal(page.update, true)
    assert.equal(page.version, LOADED)
})

test('a page that is opening files does not reload', async () => {
    const { page, watcher } = createPage({ parseStatus: 'loading' })

    await watcher.check()

    assert.deepEqual(page.opened, [])
    assert.equal(page.update, true)
})

test('a page reloads after its last file was closed', async () => {
    const { page, watcher } = createPage({ documents: [OPEN_FILE] })
    await watcher.check()

    page.documents = []
    await watcher.check()

    assert.deepEqual(page.opened, [RELOAD_URL])
})

test('the visitor loads the offered version with open files', async () => {
    const { page, watcher } = createPage({ documents: [OPEN_FILE] })
    await watcher.check()

    watcher.reload()

    assert.deepEqual(page.opened, [RELOAD_URL])
})

test('the offer ends when the server returns to the loaded version', async () => {
    const { page, watcher } = createPage({ documents: [OPEN_FILE] })
    await watcher.check()

    page.serverVersion = LOADED
    await watcher.check()

    assert.equal(page.update, false)
})

test('an unanswered question keeps the page and the offer', async () => {
    const { page, watcher } = createPage({ documents: [OPEN_FILE] })
    await watcher.check()

    for (const answer of ['', new Error('offline')]) {
        page.serverVersion = answer
        await watcher.check()
    }

    assert.equal(page.update, true)
    assert.equal(page.version, LOADED)
    assert.deepEqual(page.opened, [])
})

test('a page that was reloaded for a version does not reload again', async () => {
    const { page, watcher } = createPage({ pageUrl: RELOAD_URL })

    await watcher.check()

    assert.deepEqual(page.opened, [])
    assert.equal(page.update, false)
})

test('the page asks at the start, regularly, and when it is seen again', async () => {
    const { page, watcher } = createPage({ serverVersion: LOADED })
    const windowRef = new EventTarget()
    const documentRef = new EventTarget()
    let tick
    windowRef.setInterval = (callback) => (tick = callback)

    await watcher.start(windowRef, documentRef)
    assert.equal(page.questions, 1)
    await tick()
    assert.equal(page.questions, 2)

    documentRef.visibilityState = 'hidden'
    documentRef.dispatchEvent(new Event('visibilitychange'))
    assert.equal(page.questions, 2)
    documentRef.visibilityState = 'visible'
    documentRef.dispatchEvent(new Event('visibilitychange'))
    assert.equal(page.questions, 3)
    await new Promise((resolve) => setImmediate(resolve))
    windowRef.dispatchEvent(new Event('focus'))
    assert.equal(page.questions, 4)
})
