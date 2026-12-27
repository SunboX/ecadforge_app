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
 * @param {{ tab?: Map<string, string>, blocked?: boolean, onLine?: boolean, readyState?: string, moduleList?: string, fetch?: Function }} options
 */
function openPage({
    tab = new Map(),
    blocked = false,
    onLine = true,
    readyState = 'interactive',
    moduleList,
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
    window.setTimeout = (callback, delay) => {
        if (delay === 1000) return callback()
        page.timeout = callback
        page.budget = delay
        return callback
    }
    window.clearTimeout = (timer) => {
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

test('only the automatic retry fills the cache and waits for each body before the next request', async () => {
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
