import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate } from 'node:timers/promises'
import vm from 'node:vm'
import test from 'node:test'

const source = await readFile(
    new URL('../src/StartupGuard.mjs', import.meta.url),
    'utf8'
)

/** Creates a page node that remembers what the guard writes into it. */
function createNode() {
    const node = Object.assign(new EventTarget(), {
        attributes: {},
        children: [],
        textContent: ''
    })
    node.setAttribute = (name, value) => (node.attributes[name] = value)
    node.append = (child) => node.children.push(child)
    return node
}

/**
 * Opens the page in one tab and runs the real guard.
 * @param {{ tab?: Map<string, string>, blocked?: boolean, onLine?: boolean, readyState?: string, moduleList?: string, fetch?: Function, failModule?: boolean, entries?: string[], early?: boolean }} options
 */
function openPage({
    tab = new Map(),
    blocked = false,
    onLine = true,
    readyState = 'interactive',
    moduleList,
    entries = [],
    early = false,
    failModule = false,
    fetch
} = {}) {
    const document = new EventTarget()
    const window = new EventTarget()
    const nodes = {
        viewerStatus: createNode(),
        viewerStatusMessage: createNode()
    }
    const page = { box: nodes.viewerStatus, text: nodes.viewerStatusMessage }
    page.reloads = 0
    page.modules = []
    document.querySelectorAll = () =>
        entries.map((src, index) => ({
            dataset: early && index === 0 ? { src, early: '' } : { src }
        }))
    document.head = {
        append(script) {
            page.modules.push(script.src)
            if (failModule) script.onerror(new Error('Missing import'))
            else script.onload()
        }
    }
    document.readyState = readyState
    document.getElementById = (id) => nodes[id] ?? null
    document.querySelector = (selector) =>
        selector === 'script[data-startup-modules][type="application/json"]' &&
        moduleList
            ? { textContent: moduleList }
            : null
    document.createElement = createNode
    window.navigator = { onLine }
    window.location = { reload: () => (page.reloads += 1) }
    window.AbortController = AbortController
    window.fetch = fetch
    page.deadlines = new Set()
    window.setTimeout = (callback, delay) => {
        if (delay <= 2000) return callback()
        page.deadlines.add(callback)
        page.timeout = callback
        page.budget = delay
        return callback
    }
    window.clearTimeout = (timer) => {
        page.deadlines.delete(timer)
        if (timer === page.timeout) page.timeout = null
    }
    Object.defineProperty(window, 'sessionStorage', {
        get: () => {
            if (blocked) throw new Error('Storage blocked')
            return {
                getItem: (key) => tab.get(key) ?? null,
                setItem: (key, value) => tab.set(key, value),
                removeItem: (key) => tab.delete(key)
            }
        }
    })
    vm.runInNewContext(source, { document, window })

    page.fail = (isNeeded = true) => {
        const event = new Event('error')
        Object.defineProperty(event, 'target', {
            value: {
                matches: (selector) => {
                    assert.equal(selector, '[data-startup]')
                    return isNeeded
                }
            }
        })
        document.dispatchEvent(event)
    }
    page.parsed = () => document.dispatchEvent(new Event('DOMContentLoaded'))
    page.load = () => window.dispatchEvent(new Event('load'))
    return page
}

test('a page that misses a needed file loads itself again once', () => {
    const tab = new Map()
    const first = openPage({ tab })
    first.fail()
    first.fail()
    first.load()
    assert.equal(first.reloads, 1)
    assert.equal(first.text.textContent, '')

    const second = openPage({ tab })
    second.fail()
    second.load()
    assert.equal(second.reloads, 0)
    assert.equal(second.box.attributes['data-status'], 'error')
    assert.match(second.text.textContent, /did not load completely/)
    assert.equal(second.box.children.length, 1)

    second.box.children[0].dispatchEvent(new Event('click'))
    assert.equal(second.reloads, 1)
})

test('a complete start allows the next failed one to load again', () => {
    const tab = new Map()
    openPage({ tab }).fail()
    openPage({ tab }).load()
    assert.equal(tab.size, 0)

    const later = openPage({ tab })
    later.fail()
    assert.equal(later.reloads, 1)
})

const release = '/releases/1.2.3-012345abcdef/'
const modules = [
    'chunks/A.mjs',
    'chunks/B.mjs',
    'chunks/C.mjs',
    'main.mjs?v=1.2.3'
].map((file) => release + file)

test('the fallback before a page reload reads the release serially and waits for each body', async () => {
    const calls = []
    const bodies = []
    let finish
    const options = {
        tab: new Map(),
        moduleList: JSON.stringify(modules),
        fetch: async (url, settings) => {
            calls.push({ url, settings })
            if (url === modules[1]) throw new Error('No response')
            return {
                arrayBuffer: async () => {
                    bodies.push(url)
                    if (url === modules[0])
                        await new Promise((resolve) => (finish = resolve))
                    if (url === modules[2])
                        throw new Error('Incomplete response')
                }
            }
        }
    }
    openPage(options).load()
    assert.equal(calls.length, 0)
    const page = openPage(options)
    page.fail()
    page.fail()
    page.load()
    await setImmediate()
    assert.equal(page.reloads, 0)
    assert.equal(calls.length, 1)
    finish()
    await setImmediate()
    assert.deepEqual(
        calls.map(({ url }) => url),
        modules
    )
    assert.deepEqual(bodies, [modules[0], modules[2], modules[3]])
    assert.equal(calls[0].settings.mode, 'same-origin')
    assert.equal(calls[0].settings.redirect, 'error')
    assert.equal(page.timeout, null)
    assert.equal(page.reloads, 1)

    const next = openPage(options)
    next.fail()
    next.box.children[0].dispatchEvent(new Event('click'))
    assert.equal(next.reloads, 1)
    assert.equal(calls.length, modules.length)
})

test('one deadline aborts a stalled body and a late answer cannot trigger another reload', async () => {
    const signals = []
    let finish
    const page = openPage({
        moduleList: JSON.stringify(modules),
        fetch: async (url, { signal }) => {
            signals.push(signal)
            return {
                arrayBuffer: () =>
                    url === modules[0]
                        ? null
                        : new Promise((resolve) => (finish = resolve))
            }
        }
    })
    page.fail()
    await setImmediate()
    assert.equal(signals.length, 2)
    assert.equal(signals[0], signals[1])
    assert.ok(page.budget > 0 && page.budget <= 25000)
    page.timeout()
    assert.equal(signals[1].aborted, true)
    assert.equal(page.reloads, 1)
    finish()
    await setImmediate()
    assert.equal(signals.length, 2)
    assert.equal(page.reloads, 1)
})

test('invalid lists and paths outside a release do not interfere with the reload', async () => {
    const calls = []
    const paths = [
        '//site.test/other.mjs',
        '/api/other.mjs',
        release + '../other.mjs',
        release + '%2e%2e/other.mjs',
        release + 'entry.html',
        1,
        null
    ]
    for (const moduleList of ['invalid', '{}', JSON.stringify(paths)]) {
        const page = openPage({ moduleList, fetch: (url) => calls.push(url) })
        page.fail()
        await setImmediate()
        assert.equal(page.reloads, 1)
    }
    assert.deepEqual(calls, [])
})

test('other files and later errors leave the page alone', () => {
    const page = openPage()
    page.fail(false)
    page.load()
    page.fail()
    assert.equal(page.reloads, 0)
    assert.equal(page.text.textContent, '')
})

test('without a connection or storage only the message appears', () => {
    for (const options of [{ onLine: false }, { blocked: true }]) {
        const page = openPage(options)
        page.fail()
        assert.equal(page.reloads, 0)
        assert.match(page.text.textContent, /reload the page/)
    }
})

test('the message waits until the page has its message box', () => {
    const page = openPage({ onLine: false, readyState: 'loading' })
    page.fail()
    assert.equal(page.text.textContent, '')
    page.parsed()
    assert.match(page.text.textContent, /did not load completely/)
})

test('the page marks every file its start needs and guards them first', async () => {
    const html = await readFile(
        new URL('../src/index.html', import.meta.url),
        'utf8'
    )
    const files = [
        ...html.matchAll(
            /<script\b[^>]*\ssrc="[^"]+"[^>]*>|<link\b[^>]*rel="stylesheet"[^>]*>/g
        )
    ].map(([tag]) => tag)

    assert.match(files[0], /data-inline src="\/StartupGuard\.mjs"/)
    assert.ok(files.length > 3)
    for (const tag of files.slice(1)) assert.match(tag, /\sdata-startup\s/)
    assert.match(html, /id="viewerStatus"/)
    assert.match(html, /id="viewerStatusMessage"/)
})

/**
 * Installs the entry points and module list of a built page.
 * @param {Parameters<typeof openPage>[0]} options Browser and network.
 * @returns {ReturnType<typeof openPage>} Page containing the guard.
 */
function builtPage(options) {
    const files = [
        'app.mjs?v=5',
        'terms.mjs?v=5',
        'one.mjs',
        'two.mjs',
        'three.mjs',
        'four.mjs'
    ].map((file) => release + file)
    return openPage({
        entries: files.slice(0, 2),
        moduleList: JSON.stringify(files),
        ...options
    })
}

/**
 * Starts a built page with each response body held until the test settles it.
 * @param {Parameters<typeof openPage>[0]} [options] Page and manifest overrides.
 */
function holdStartupBodies(options = {}) {
    const requests = []
    const page = builtPage({
        ...options,
        async fetch(url) {
            const body = new Promise((resolve, reject) => {
                requests.push({ url, resolve, reject })
            })
            return { ok: true, arrayBuffer: () => body }
        }
    })
    page.parsed()
    page.load()
    return { page, requests }
}

const earlyEntry = release + 'early.mjs?v=5'
const uiEntries = [modules[3], release + 'terms.mjs?v=5']
const uiModules = [modules[2], ...uiEntries]
const startupGraph = {
    entries: [earlyEntry, ...uiEntries],
    moduleList: JSON.stringify([
        modules[0],
        modules[1],
        earlyEntry,
        ...uiModules
    ])
}

test('only a marked first entry runs when its last pending dependency arrives', async () => {
    for (const early of [false, true]) {
        const { page, requests } = holdStartupBodies({ ...startupGraph, early })
        await setImmediate()
        requests[1].resolve()
        requests[2].resolve()
        await setImmediate()
        // A later UI dependency must not count towards the early entry.
        requests[3].resolve()
        await setImmediate()
        assert.deepEqual(page.modules, [])

        requests[0].resolve()
        await setImmediate()
        assert.deepEqual(page.modules, early ? [earlyEntry] : [])
        requests[4].resolve()
        await setImmediate()
        assert.deepEqual(page.modules, early ? [earlyEntry] : [])
        requests[5].resolve()
        await setImmediate()
        assert.deepEqual(page.modules, startupGraph.entries)
    }
})

test('the early entry waits for a retried dependency and runs once during serial recovery', async () => {
    const { page, requests } = holdStartupBodies({
        ...startupGraph,
        early: true
    })
    await setImmediate()
    requests[0].reject(new TypeError('Short body'))
    await setImmediate()
    requests[1].resolve()
    requests[2].resolve()
    await setImmediate()
    assert.equal(requests[3].url, modules[0])
    assert.deepEqual(page.modules, [])
    requests[3].resolve()
    for (const [index, url] of uiModules.entries()) {
        await setImmediate()
        assert.deepEqual(page.modules, [earlyEntry])
        assert.equal(requests.length, 5 + index)
        assert.equal(requests.at(-1).url, url)
        requests.at(-1).resolve()
    }
    await setImmediate()
    assert.deepEqual(page.modules, startupGraph.entries)
    assert.equal(page.reloads, 0)
})

test('each free slot starts another transfer while the first body is still pending', async () => {
    const { page, requests } = holdStartupBodies()
    await setImmediate()
    assert.equal(requests.length, 3)
    for (const index of [1, 3, 4]) {
        const started = requests.length
        requests[index].resolve()
        await setImmediate()
        assert.equal(requests.length, started + 1)
    }
    requests[2].resolve()
    requests[5].resolve()
    await setImmediate()
    assert.deepEqual(page.modules, [])
    requests[0].resolve()
    await setImmediate()
    assert.deepEqual(page.modules, [requests[0].url, requests[1].url])
})

test('a failed body stops new transfers, drains active ones and retries serially', async () => {
    const { page, requests } = holdStartupBodies()
    await setImmediate()
    assert.equal(requests.length, 3)
    requests[2].reject(new TypeError('Short body'))
    await setImmediate()
    assert.equal(requests.length, 3)
    requests[0].resolve()
    await setImmediate()
    assert.equal(requests.length, 3)
    requests[1].reject(new TypeError('Reset'))
    const remaining = [
        requests[1].url,
        requests[2].url,
        release + 'two.mjs',
        release + 'three.mjs',
        release + 'four.mjs'
    ]
    for (const [index, url] of remaining.entries()) {
        await setImmediate()
        assert.equal(requests.length, 4 + index)
        assert.equal(requests.at(-1).url, url)
        assert.deepEqual(page.modules, [])
        requests.at(-1).resolve()
    }
    await setImmediate()
    assert.deepEqual(page.modules, [requests[0].url, requests[1].url])
    assert.equal(page.reloads, 0)
})

test('interrupted transfers retry individually before either module runs', async () => {
    const calls = []
    let reading = 0
    let peak = 0
    const page = builtPage({
        blocked: true,
        async fetch(url) {
            assert.deepEqual(page.modules, [])
            const first = !calls.includes(url)
            calls.push(url)
            if (first && url === release + 'terms.mjs?v=5')
                throw new TypeError('Reset')
            if (first && url === release + 'two.mjs')
                return { ok: false, status: 503 }
            return {
                ok: true,
                async arrayBuffer() {
                    peak = Math.max(peak, ++reading)
                    await Promise.resolve()
                    reading--
                    if (first && url === release + 'one.mjs')
                        throw new TypeError('Short body')
                }
            }
        }
    })
    page.parsed()
    page.load()
    await setImmediate()
    assert.deepEqual(calls, [
        release + 'app.mjs?v=5',
        release + 'terms.mjs?v=5',
        release + 'one.mjs',
        release + 'terms.mjs?v=5',
        release + 'one.mjs',
        release + 'two.mjs',
        release + 'two.mjs',
        release + 'three.mjs',
        release + 'four.mjs'
    ])
    assert.equal(peak, 2)
    assert.deepEqual(page.modules, [
        release + 'app.mjs?v=5',
        release + 'terms.mjs?v=5'
    ])
    assert.equal(page.reloads, 0)
    assert.equal(page.text.textContent, '')
})

test('the guard waits for complete responses after the window load event', async () => {
    const tab = new Map()
    builtPage({ tab }).fail()
    const waiting = []
    const page = builtPage({
        tab,
        fetch: async () => ({
            ok: true,
            arrayBuffer: () => new Promise((resolve) => waiting.push(resolve))
        })
    })
    page.parsed()
    page.load()
    for (let batch = 0; batch < 2; batch++) {
        await setImmediate()
        assert.equal(waiting.length, 3)
        assert.deepEqual(page.modules, [])
        assert.equal(tab.size, 1)
        for (const resolve of waiting.splice(0)) resolve()
    }
    await setImmediate()
    assert.equal(page.modules.length, 2)
    assert.equal(tab.size, 0)
})

test('a permanently interrupted response stops with one manual reload button', async () => {
    for (const onLine of [true, false]) {
        let attempts = 0
        const page = builtPage({
            onLine,
            async fetch(url) {
                if (url === release + 'one.mjs') {
                    attempts++
                    throw new TypeError('Reset')
                }
                return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }
            }
        })
        page.parsed()
        page.load()
        await setImmediate()
        assert.equal(attempts, onLine ? 4 : 1)
        assert.deepEqual(page.modules, [])
        assert.equal(page.reloads, 0)
        assert.equal(page.box.children.length, 1)
        assert.match(page.text.textContent, /reload the page/)
    }
})

test('a missing release or failed native load can refresh the page only once', async () => {
    for (const failModule of [true, false]) {
        const tab = new Map()
        for (const retry of [false, true]) {
            const page = builtPage({
                tab,
                failModule,
                fetch: async () =>
                    failModule
                        ? {
                              ok: true,
                              arrayBuffer: async () => new ArrayBuffer(1)
                          }
                        : { ok: false, status: 404 }
            })
            page.parsed()
            page.load()
            await setImmediate()
            assert.equal(page.reloads, retry ? 0 : 1)
            assert.equal(page.box.children.length, retry ? 1 : 0)
            assert.equal(page.modules.length, failModule ? 1 : 0)
        }
    }
})

test('the per-file deadline covers a stalled response body', async () => {
    let calls = 0
    const page = builtPage({
        async fetch(url, { signal }) {
            if (url === release + 'one.mjs' && ++calls === 1) {
                return {
                    ok: true,
                    arrayBuffer: () =>
                        new Promise((resolve, reject) => {
                            signal.addEventListener('abort', () =>
                                reject(signal.reason)
                            )
                        })
                }
            }
            return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }
        }
    })
    page.parsed()
    page.load()
    await setImmediate()
    assert.equal(page.deadlines.size, 1)
    assert.equal(page.modules.length, 0)
    for (const abort of page.deadlines) abort()
    await setImmediate()
    assert.equal(page.deadlines.size, 0)
    assert.equal(page.modules.length, 2)
    assert.equal(calls, 2)
    assert.equal(page.reloads, 0)
})
