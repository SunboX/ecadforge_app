import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerPcbStateHandlers } from '../src/AppControllerPcbStateHandlers.mjs'
import { BrowserAddress } from '../src/BrowserAddress.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { ViewDeepLinkState } from '../src/ViewDeepLinkState.mjs'

/**
 * Creates a browser window whose timers run on demand.
 * @param {string} [href] Address of the page.
 * @returns {any}
 */
const createWindow = (href = 'https://ecad.invalid/') => {
    const listeners = new Map()
    const timers = new Map()
    const written = []
    const window = {
        written,
        timers,
        location: { href },
        history: {
            state: { kept: true },
            replaceState(state, _title, next) {
                written.push(next)
                assert.deepEqual(state, { kept: true })
                window.location.href = next
            }
        },
        setTimeout(work, delay) {
            const id = timers.size + 1
            timers.set(id, { work, delay })
            return id
        },
        clearTimeout: (id) => timers.delete(id),
        addEventListener: (type, listener) => listeners.set(type, listener),
        removeEventListener(type, listener) {
            if (listeners.get(type) === listener) listeners.delete(type)
        },
        dispatch: (type) => listeners.get(type)?.(),
        listenerCount: () => listeners.size
    }
    return window
}

/** @type {(name: string) => (href: string) => string} */
const withNet = (name) => (href) => {
    const url = new URL(href)
    if (name) url.searchParams.set('net', name)
    else url.searchParams.delete('net')
    return url.href
}

test('BrowserAddress writes an address at once unless it may wait', () => {
    const window = createWindow()

    BrowserAddress.replace(withNet('GND'), window)

    assert.deepEqual(window.written, ['https://ecad.invalid/?net=GND'])
    assert.equal(window.timers.size, 0)
    // An address that stays the same is not written again.
    BrowserAddress.replace(withNet('GND'), window)
    assert.equal(window.written.length, 1)
})

test('BrowserAddress writes only the last address after a pause', () => {
    const window = createWindow()

    for (const name of ['A', 'B', 'C']) {
        BrowserAddress.replace(withNet(name), window, { canWait: true })
        assert.match(BrowserAddress.read(window), new RegExp('net=' + name))
    }

    assert.deepEqual(window.written, [])
    assert.equal(window.timers.size, 1)
    const [{ work, delay }] = window.timers.values()
    assert.ok(delay >= 500)
    work()
    assert.deepEqual(window.written, ['https://ecad.invalid/?net=C'])
    assert.equal(window.listenerCount(), 0)
    assert.equal(BrowserAddress.read(window), window.location.href)
})

test('BrowserAddress writes when the page loses the focus or closes', () => {
    for (const type of ['blur', 'pagehide']) {
        const window = createWindow()
        BrowserAddress.replace(withNet('A'), window, { canWait: true })

        window.dispatch(type)

        assert.deepEqual(window.written, ['https://ecad.invalid/?net=A'])
        assert.equal(window.timers.size, 0)
        assert.equal(window.listenerCount(), 0)
    }
})

test('BrowserAddress builds each address on the one that still waits', () => {
    const window = createWindow()
    const withView = (href) => {
        const url = new URL(href)
        url.searchParams.set('view', '3d')
        return url.href
    }

    BrowserAddress.replace(withNet('A'), window, { canWait: true })
    BrowserAddress.replace(withView, window)

    assert.deepEqual(window.written, ['https://ecad.invalid/?net=A&view=3d'])
    assert.equal(window.timers.size, 0)

    // Whatever returns to the written address leaves nothing to write.
    BrowserAddress.replace(withNet('B'), window, { canWait: true })
    BrowserAddress.replace(withNet('A'), window, { canWait: true })
    assert.equal(window.timers.size, 0)
    assert.equal(window.written.length, 1)
})

test('BrowserAddress works without timers and without a history', () => {
    const { setTimeout: _timer, ...window } = createWindow()
    window.history.replaceState = (_state, _title, href) => {
        window.location = { href }
    }
    BrowserAddress.replace(withNet('A'), window, { canWait: true })
    assert.equal(window.location.href, 'https://ecad.invalid/?net=A')

    BrowserAddress.replace(() => assert.fail(), { location: { href: 'x' } })
    BrowserAddress.replace(() => assert.fail(), {})
    assert.equal(BrowserAddress.read({}), '')
})

test('The view of the address is read before a waiting one is written', () => {
    const window = createWindow('https://ecad.invalid/?view=pcb')

    ViewDeepLinkState.update('pcb', window, {
        canWait: true,
        componentKey: 'R1'
    })
    ViewDeepLinkState.update('pcb', window, {
        canWait: true,
        componentKey: 'R1',
        netName: 'GND'
    })
    assert.deepEqual(window.written, [])
    ViewDeepLinkState.update('schematic', window, { componentKey: '' })

    assert.equal(window.written.length, 1)
    const { searchParams } = new URL(window.location.href)
    assert.equal(searchParams.get('view'), 'schematic')
    assert.equal(searchParams.get('net'), 'GND')
    assert.equal(searchParams.get('component'), null)
})

test('One click changes the state of the app once', () => {
    const documents = [{ id: 'board', documentModel: Object.freeze({}) }]
    const state = new AppState({ documents, activeDocumentId: 'board' })
    const callbacks = {}
    const view = new Proxy(
        {},
        {
            get: (_view, name) => (callback) => {
                callbacks[name] = callback
            }
        }
    )
    AppControllerPcbStateHandlers.bind(view, state)
    const changes = []
    state.subscribe((snapshot, paths) => {
        if (paths) changes.push({ snapshot, paths: paths.flat().sort() })
    })
    const click = (componentKey, netName) => {
        callbacks.bindPcbComponentSelectionChange(
            { documentId: 'board', componentKey, source: 'pcb-board' },
            { isFollowed: true }
        )
        callbacks.bindPcbNetSelectionChange({
            documentId: 'board',
            netName,
            source: 'pcb-board'
        })
        return changes.splice(0)
    }

    // Neither a part nor a net below the pointer, and nothing is selected.
    assert.deepEqual(click('', ''), [])

    const [both, ...others] = click('R1', 'GND')
    assert.deepEqual(others, [])
    assert.deepEqual(both.snapshot.selectedPcbComponents, { board: 'R1' })
    assert.deepEqual(both.snapshot.selectedNets, { board: 'GND' })
    assert.equal(both.snapshot.activeSidebarTab, 'nets')
    assert.deepEqual(both.paths, [
        'activeSidebarTab',
        'selectedNets',
        'selectedPcbComponents'
    ])

    const [part, ...further] = click('R2', '')
    assert.deepEqual(further, [])
    assert.deepEqual(part.snapshot.selectedPcbComponents, { board: 'R2' })
    assert.deepEqual(part.snapshot.selectedNets, {})
    assert.equal(part.snapshot.activeSidebarTab, 'components')

    const [none, ...last] = click('', '')
    assert.deepEqual(last, [])
    assert.deepEqual(none.snapshot.selectedPcbComponents, {})
    assert.deepEqual(click('', ''), [])
})
