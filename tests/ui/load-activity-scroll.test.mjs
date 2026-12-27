import assert from 'node:assert/strict'
import test from 'node:test'
import { LoadActivityIndicator } from '../../src/ui/LoadActivityIndicator.mjs'

/** Height of the fake window. */
const WINDOW_HEIGHT = 800

/** App states of one load that starts on the landing page. */
const IDLE = { parseStatus: 'idle', documentModel: null }
const LOADING = { parseStatus: 'loading', documentModel: null }
const DRAWN = { parseStatus: 'loading', documentModel: null, earlyDrawing: {} }
const OPENED = { parseStatus: 'ready', documentModel: {} }
const FAILED = { parseStatus: 'error', documentModel: null }

/**
 * Creates an indicator on a fake page that records every scroll.
 * @param {{ indicatorTop?: number, tabsTop?: number, messageTop?: number }} [options] Places of the elements in the window.
 * @returns {{ indicator: LoadActivityIndicator, scrolls: object[] }}
 */
function createPage(options = {}) {
    const scrolls = []
    const page = {
        defaultView: {
            innerHeight: WINDOW_HEIGHT
        },
        getElementById: (id) => (id === 'landingStatusMessage' ? message : null)
    }
    const createElement = (name, top) => ({
        ownerDocument: page,
        getBoundingClientRect: () => ({ top, bottom: top + 40 }),
        scrollIntoView: ({ block, behavior }) =>
            scrolls.push({ name, block, behavior })
    })
    const message = createElement('message', options.messageTop ?? 300)
    const tabs = createElement('tabs', options.tabsTop ?? 0)
    const node = Object.assign(
        createElement('indicator', options.indicatorTop ?? 1100),
        {
            parentElement: { closest: () => tabs },
            querySelector: () => ({})
        }
    )
    return {
        indicator: new LoadActivityIndicator(node, (key) => key),
        scrolls
    }
}

test('a load started on the landing page scrolls to the indicator once', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(IDLE)
    assert.deepEqual(scrolls, [])

    indicator.follow(LOADING)
    indicator.follow(LOADING)
    assert.deepEqual(scrolls, [
        { name: 'indicator', block: 'center', behavior: 'instant' }
    ])
})

test('an indicator that is already visible does not move the page', () => {
    const { indicator, scrolls } = createPage({ indicatorTop: 500 })

    indicator.follow(LOADING)
    indicator.follow(OPENED)

    assert.deepEqual(scrolls, [])
})

test('an indicator cut off at the edge of the window counts as hidden', () => {
    for (const indicatorTop of [-10, WINDOW_HEIGHT - 30]) {
        const { indicator, scrolls } = createPage({ indicatorTop })
        indicator.follow(LOADING)
        assert.equal(scrolls.length, 1)
    }
})

test('the opened document takes the place of the indicator in view', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(LOADING)
    indicator.follow(OPENED)
    indicator.follow(OPENED)

    // Also when the tabs are still visible, because the page has been moved.
    assert.deepEqual(scrolls.slice(1), [
        { name: 'tabs', block: 'start', behavior: 'instant' }
    ])
})

test('a document that opens outside the window is scrolled into view', () => {
    const { indicator, scrolls } = createPage({
        indicatorTop: 500,
        tabsTop: -240
    })

    indicator.follow(LOADING)
    indicator.follow(OPENED)

    assert.deepEqual(scrolls, [
        { name: 'tabs', block: 'start', behavior: 'instant' }
    ])
})

test('a failed load scrolls back to its message and a new try to the indicator', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(LOADING)
    indicator.follow(FAILED)
    indicator.follow(LOADING)

    assert.deepEqual(
        scrolls.map(({ name }) => name),
        ['indicator', 'message', 'indicator']
    )
})

test('the first drawing of a document counts as the opened document', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(LOADING)
    indicator.follow(DRAWN)
    indicator.follow(DRAWN)
    indicator.follow(OPENED)

    assert.deepEqual(
        scrolls.map(({ name }) => name),
        ['indicator', 'tabs']
    )
})

test('a load that fails after its first drawing shows the message', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(LOADING)
    indicator.follow(DRAWN)
    indicator.follow(FAILED)
    indicator.follow(FAILED)

    assert.deepEqual(
        scrolls.map(({ name }) => name),
        ['indicator', 'tabs', 'message']
    )
})

test('loading over an open document and going back do not move the page', () => {
    const { indicator, scrolls } = createPage()

    indicator.follow(OPENED)
    indicator.follow({ parseStatus: 'loading', documentModel: {} })
    indicator.follow(OPENED)
    indicator.follow(IDLE)

    assert.deepEqual(scrolls, [])
})

test('a load stays beside the file controls until the viewer opens', () => {
    let landing = true
    const host = () => {
        const element = {
            appendChild: (node) => (node.parentElement = element)
        }
        return element
    }
    const notice = host()
    const tabs = host()
    // The landing page hides the viewer, which has a loading message as well.
    const message = host()
    const content = {
        querySelector: (selector) =>
            landing && selector.includes('.viewer-loading') ? message : null
    }
    const node = {
        hidden: false,
        parentElement: tabs,
        querySelector: () => ({}),
        ownerDocument: {
            getElementById: (id) => (id === 'viewContent' ? content : null),
            querySelector: (selector) =>
                landing &&
                selector === 'body:not(.is-viewer-mode) #dropZone .start-notice'
                    ? notice
                    : null
        }
    }
    const indicator = new LoadActivityIndicator(node, (key) => key)
    indicator.place()
    assert.equal(node.parentElement, notice)
    landing = false
    indicator.place()
    assert.equal(node.parentElement, tabs)
})
