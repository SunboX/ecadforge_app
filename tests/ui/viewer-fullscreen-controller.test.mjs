import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerFullscreenController } from '../../src/ui/ViewerFullscreenController.mjs'

/**
 * Event target with attributes and text, as far as the button needs them.
 */
class FakeElement extends EventTarget {
    /** @type {Map<string, string>} */
    #attributes = new Map()

    constructor() {
        super()
        this.textContent = ''
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, value)
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | undefined}
     */
    getAttribute(name) {
        return this.#attributes.get(name)
    }
}

/**
 * Document whose fullscreen mode behaves like that of a browser.
 */
class FakeDocument extends EventTarget {
    /**
     * @param {{ request?: ((enter: () => void) => Promise<void>) | null }} [options] Answer of the browser to a fullscreen request, or null for a browser without fullscreen mode.
     */
    constructor({ request = async (enter) => enter() } = {}) {
        super()
        this.classes = new Set()
        this.fullscreenElement = null
        this.exitCount = 0
        this.isDialogOpen = false
        this.button = new FakeElement()
        this.label = new FakeElement()
        this.documentElement = {}
        if (request) {
            this.documentElement.requestFullscreen = () =>
                request(() => this.switchTo(this.documentElement))
        }
        this.body = {
            classList: {
                toggle: (name, isOn) =>
                    this.classes[isOn ? 'add' : 'delete'](name)
            }
        }
    }

    /**
     * @param {string} selector CSS selector.
     * @returns {object | null}
     */
    querySelector(selector) {
        if (selector === '#fullscreenToggle') return this.button
        if (selector === '#fullscreenToggleLabel') return this.label
        if (selector === 'dialog[open]') return this.isDialogOpen ? {} : null
        return null
    }

    /**
     * Changes the fullscreen element the way a browser reports it.
     * @param {object | null} element New fullscreen element.
     * @returns {void}
     */
    switchTo(element) {
        this.fullscreenElement = element
        this.dispatchEvent(new Event('fullscreenchange'))
    }

    /**
     * Ends the fullscreen mode.
     * @returns {Promise<void>}
     */
    async exitFullscreen() {
        this.exitCount += 1
        this.switchTo(null)
    }

    /**
     * Presses one key.
     * @param {string} key Key name.
     * @returns {void}
     */
    press(key) {
        this.dispatchEvent(Object.assign(new Event('keydown'), { key }))
    }
}

/**
 * Creates a controller whose translation shows the key.
 * @param {FakeDocument} documentRef Fake document.
 * @returns {ViewerFullscreenController}
 */
function createController(documentRef) {
    return new ViewerFullscreenController(documentRef, {
        translate: (key) => `<${key}>`
    })
}

/**
 * Clicks the button and waits for the answer of the browser.
 * @param {FakeDocument} documentRef Fake document.
 * @returns {Promise<void>}
 */
async function click(documentRef) {
    documentRef.button.dispatchEvent(new Event('click'))
    await new Promise((resolve) => setImmediate(resolve))
}

/**
 * Asserts that layout and button agree about the mode.
 * @param {FakeDocument} documentRef Fake document.
 * @param {ViewerFullscreenController} controller Controller.
 * @param {boolean} isActive Expected mode.
 * @returns {void}
 */
function assertMode(documentRef, controller, isActive) {
    const key = isActive ? 'view.fullscreenExit' : 'view.fullscreenEnter'
    assert.equal(controller.isActive, isActive)
    assert.equal(documentRef.classes.has('is-viewer-fullscreen'), isActive)
    assert.equal(documentRef.label.textContent, `<${key}>`)
    assert.equal(documentRef.label.getAttribute('data-i18n'), key)
    assert.equal(documentRef.button.getAttribute('title'), `<${key}>`)
    assert.equal(
        documentRef.button.getAttribute('data-i18n-attr'),
        `title:${key}`
    )
}

test('the button fills the screen and brings the page back', async () => {
    const documentRef = new FakeDocument()
    const controller = createController(documentRef)

    await click(documentRef)
    assert.equal(documentRef.fullscreenElement, documentRef.documentElement)
    assertMode(documentRef, controller, true)

    await click(documentRef)
    assert.equal(documentRef.fullscreenElement, null)
    assertMode(documentRef, controller, false)
})

test('the page comes back when the browser ends its fullscreen mode', async () => {
    const documentRef = new FakeDocument()
    const controller = createController(documentRef)
    await click(documentRef)

    documentRef.switchTo(null)

    assertMode(documentRef, controller, false)
    assert.equal(documentRef.exitCount, 0)
})

for (const [name, request] of [
    ['without a fullscreen mode', null],
    ['that refuses it', () => Promise.reject(new TypeError('denied'))]
]) {
    test(`the document fills the window in a browser ${name}`, async () => {
        const documentRef = new FakeDocument({ request })
        const controller = createController(documentRef)

        await click(documentRef)
        assertMode(documentRef, controller, true)

        documentRef.press('a')
        assertMode(documentRef, controller, true)
        documentRef.press('Escape')
        assertMode(documentRef, controller, false)

        await click(documentRef)
        await click(documentRef)
        assertMode(documentRef, controller, false)
        assert.equal(documentRef.exitCount, 0)
    })
}

test('Escape closes an open dialog before it leaves the filled window', async () => {
    const documentRef = new FakeDocument({ request: null })
    const controller = createController(documentRef)
    await click(documentRef)

    documentRef.isDialogOpen = true
    documentRef.press('Escape')
    assertMode(documentRef, controller, true)

    documentRef.isDialogOpen = false
    documentRef.press('Escape')
    assertMode(documentRef, controller, false)
})

test('leaving before the browser has answered does not end in fullscreen', async () => {
    let answer = () => {}
    const documentRef = new FakeDocument({
        request: (enter) =>
            new Promise((resolve) => {
                answer = () => {
                    enter()
                    resolve()
                }
            })
    })
    const controller = createController(documentRef)
    await click(documentRef)
    await click(documentRef)

    answer()
    await new Promise((resolve) => setImmediate(resolve))

    assert.equal(documentRef.fullscreenElement, null)
    assertMode(documentRef, controller, false)
})

test('the first drawing of a document can fill the screen', async () => {
    const documentRef = new FakeDocument()
    const controller = createController(documentRef)
    await click(documentRef)

    controller.render({ documentModel: null, earlyDrawing: {} })
    assertMode(documentRef, controller, true)
    controller.render({ documentModel: {}, earlyDrawing: null })
    assertMode(documentRef, controller, true)
})

test('the landing page is never shown in fullscreen', async () => {
    const documentRef = new FakeDocument()
    const controller = createController(documentRef)
    await click(documentRef)

    controller.render({ documentModel: {} })
    assertMode(documentRef, controller, true)

    controller.render({ documentModel: null })
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(documentRef.fullscreenElement, null)
    assertMode(documentRef, controller, false)
})
