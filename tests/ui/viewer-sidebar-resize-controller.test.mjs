import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerSidebarResizeController } from '../../src/ui/ViewerSidebarResizeController.mjs'

const STORAGE_KEY = 'ecadforge.sidebarWidth'
const DEFAULT_WIDTH = 512

/**
 * Handle that records attributes, classes, and the captured pointer.
 */
class FakeHandle extends EventTarget {
    constructor() {
        super()
        this.attributes = new Map()
        this.classes = new Set()
        this.capturedPointer = null
        this.classList = {
            add: (name) => this.classes.add(name),
            remove: (name) => this.classes.delete(name)
        }
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.attributes.set(name, value)
    }

    /**
     * @param {number} pointerId Pointer id.
     * @returns {void}
     */
    setPointerCapture(pointerId) {
        this.capturedPointer = pointerId
    }

    /**
     * Sends one input event to the handle.
     * @param {string} type Event type.
     * @param {object} [values] Event values.
     * @returns {Event}
     */
    send(type, values = {}) {
        const event = Object.assign(
            new Event(type, { cancelable: true }),
            values
        )
        this.dispatchEvent(event)
        return event
    }

    /**
     * Sends one pointer event of the main button.
     * @param {string} type Event type without the `pointer` prefix.
     * @param {number} clientX Horizontal position.
     * @param {object} [values] Further event values.
     * @returns {Event}
     */
    point(type, clientX, values = {}) {
        return this.send('pointer' + type, {
            pointerId: 1,
            button: 0,
            clientX,
            ...values
        })
    }
}

/**
 * Page whose sidebar gets its width the way the stylesheet gives it.
 */
class FakePage {
    /**
     * @param {number} [stageWidth] Width of sidebar and drawing together.
     */
    constructor(stageWidth = 1400) {
        this.stageWidth = stageWidth
        this.handle = new FakeHandle()
        this.properties = new Map()
        this.stage = {
            style: {
                setProperty: (name, value) => this.properties.set(name, value),
                removeProperty: (name) => this.properties.delete(name)
            },
            getBoundingClientRect: () => ({ width: this.stageWidth })
        }
        this.sidebar = {
            getBoundingClientRect: () => ({ width: this.sidebarWidth })
        }
    }

    /**
     * Resolves the CSS value of the sidebar column as a browser does.
     * @returns {number}
     */
    get sidebarWidth() {
        const value = this.properties.get('--viewer-sidebar-width')
        if (value === undefined) return DEFAULT_WIDTH
        const [, min, wanted, reserved] =
            /^clamp\((\d+)px, (-?\d+)px, 100% - (\d+)px\)$/u
                .exec(value)
                .map(Number)
        return Math.max(min, Math.min(wanted, this.stageWidth - reserved))
    }

    /**
     * @param {string} selector CSS selector.
     * @returns {object | null}
     */
    querySelector(selector) {
        return (
            {
                '#viewerStage': this.stage,
                '#documentRail': this.sidebar,
                '#sidebarResizeHandle': this.handle
            }[selector] || null
        )
    }

    /**
     * Drags the handle and lets it go.
     * @param {number[]} positions Horizontal positions of the pointer.
     * @returns {void}
     */
    drag(...positions) {
        this.handle.point('down', positions[0])
        for (const position of positions.slice(1)) {
            this.handle.point('move', position)
        }
        this.handle.point('up', positions.at(-1))
    }
}

/**
 * Creates a browser storage that keeps its values in memory.
 * @param {Record<string, string>} [values] Initial values.
 * @returns {{ values: Map<string, string>, getItem: Function, setItem: Function, removeItem: Function }}
 */
function createStorage(values = {}) {
    const entries = new Map(Object.entries(values))
    return {
        values: entries,
        getItem: (key) => entries.get(key) ?? null,
        setItem: (key, value) => entries.set(key, value),
        removeItem: (key) => entries.delete(key)
    }
}

/**
 * Observer that reports a layout change on demand.
 */
class FakeResizeObserver {
    /** @type {FakeResizeObserver[]} */
    static instances = []

    /**
     * @param {() => void} callback Layout callback.
     */
    constructor(callback) {
        this.callback = callback
        this.targets = []
        FakeResizeObserver.instances.push(this)
    }

    /**
     * @param {object} target Observed element.
     * @returns {void}
     */
    observe(target) {
        this.targets.push(target)
    }
}

/**
 * Creates the controller for one page visit.
 * @param {FakePage} page Fake page.
 * @param {object | null} storage Browser storage.
 * @returns {ViewerSidebarResizeController}
 */
function visit(page, storage) {
    return new ViewerSidebarResizeController(page, {
        storage,
        ResizeObserver: FakeResizeObserver
    })
}

test('dragging the handle changes the width and later visits keep it', () => {
    const storage = createStorage()
    const page = new FakePage()
    visit(page, storage)
    assert.equal(page.sidebarWidth, DEFAULT_WIDTH)

    page.handle.point('down', 520)
    assert.equal(page.handle.capturedPointer, 1)
    assert.ok(page.handle.classes.has('is-dragging'))
    page.handle.point('move', 600)
    assert.equal(page.sidebarWidth, 592)
    assert.equal(storage.values.size, 0)
    page.handle.point('move', 640)
    page.handle.point('up', 640)

    assert.equal(page.sidebarWidth, 632)
    assert.ok(!page.handle.classes.has('is-dragging'))
    assert.equal(storage.values.get(STORAGE_KEY), '632')

    page.handle.point('move', 900)
    assert.equal(page.sidebarWidth, 632)

    const nextPage = new FakePage()
    visit(nextPage, storage)
    assert.equal(nextPage.sidebarWidth, 632)
})

test('sidebar and drawing both keep a usable width', () => {
    const storage = createStorage()
    const page = new FakePage(1400)
    visit(page, storage)

    page.drag(520, 5000)
    assert.equal(page.sidebarWidth, 1060)
    assert.equal(storage.values.get(STORAGE_KEY), '1060')

    page.drag(1068, -5000)
    assert.equal(page.sidebarWidth, 320)
    assert.equal(storage.values.get(STORAGE_KEY), '320')
})

test('a narrow window limits the width without forgetting the chosen one', () => {
    const storage = createStorage({ [STORAGE_KEY]: '900' })
    const page = new FakePage(1000)
    visit(page, storage)
    assert.equal(page.sidebarWidth, 660)

    page.stageWidth = 1600
    assert.equal(page.sidebarWidth, 900)
    assert.equal(storage.values.get(STORAGE_KEY), '900')
})

test('a click without movement leaves the default width alone', () => {
    const storage = createStorage()
    const page = new FakePage()
    visit(page, storage)

    page.drag(520, 520)

    assert.equal(page.properties.size, 0)
    assert.equal(storage.values.size, 0)
})

test('only the pointer that pressed the main button moves the handle', () => {
    const storage = createStorage()
    const page = new FakePage()
    visit(page, storage)

    page.handle.point('down', 520, { button: 2 })
    page.handle.point('move', 700)
    assert.equal(page.sidebarWidth, DEFAULT_WIDTH)

    page.handle.point('down', 520)
    page.handle.point('down', 100, { pointerId: 2 })
    page.handle.point('move', 100, { pointerId: 2 })
    page.handle.point('up', 100, { pointerId: 2 })
    assert.equal(page.sidebarWidth, DEFAULT_WIDTH)
    page.handle.point('move', 560)
    assert.equal(page.sidebarWidth, 552)
})

test('the width is kept when the browser takes the pointer away', () => {
    const storage = createStorage()
    const page = new FakePage()
    visit(page, storage)

    page.handle.point('down', 520)
    page.handle.point('move', 620)
    page.handle.send('lostpointercapture', { pointerId: 1 })

    assert.ok(!page.handle.classes.has('is-dragging'))
    assert.equal(storage.values.get(STORAGE_KEY), '612')
})

test('a double-click brings the default width back for good', () => {
    const storage = createStorage({ [STORAGE_KEY]: '700' })
    const page = new FakePage()
    visit(page, storage)
    assert.equal(page.sidebarWidth, 700)

    page.handle.send('dblclick')

    assert.equal(page.sidebarWidth, DEFAULT_WIDTH)
    assert.equal(storage.values.has(STORAGE_KEY), false)
})

test('the keyboard moves the handle and leaves other keys to the page', () => {
    const storage = createStorage()
    const page = new FakePage()
    visit(page, storage)

    for (const [key, width] of [
        ['ArrowRight', 528],
        ['ArrowLeft', 512],
        ['Home', 320],
        ['ArrowLeft', 320],
        ['End', 1060],
        ['ArrowRight', 1060]
    ]) {
        const event = page.handle.send('keydown', { key })
        assert.equal(event.defaultPrevented, true, key)
        assert.equal(page.sidebarWidth, width, key)
        assert.equal(storage.values.get(STORAGE_KEY), String(width), key)
    }

    for (const values of [
        { key: 'Tab' },
        { key: 'ArrowUp' },
        { key: 'ArrowLeft', altKey: true },
        { key: 'ArrowLeft', metaKey: true }
    ]) {
        const event = page.handle.send('keydown', values)
        assert.equal(event.defaultPrevented, false, values.key)
        assert.equal(page.sidebarWidth, 1060, values.key)
    }
})

test('assistive technology learns the position and its limits', () => {
    const page = new FakePage(1400)
    FakeResizeObserver.instances = []
    visit(page, createStorage())
    const [observer] = FakeResizeObserver.instances
    assert.deepEqual(observer.targets, [page.stage, page.sidebar])

    observer.callback()
    const { attributes } = page.handle
    assert.equal(attributes.get('aria-valuemin'), '320')
    assert.equal(attributes.get('aria-valuemax'), '1060')
    assert.equal(attributes.get('aria-valuenow'), '512')
    assert.equal(attributes.get('aria-valuetext'), '512 px')

    page.drag(520, 560)
    assert.equal(attributes.get('aria-valuenow'), '552')

    page.stageWidth = 860
    observer.callback()
    assert.equal(attributes.get('aria-valuemax'), '520')
    assert.equal(attributes.get('aria-valuenow'), '520')
})

test('unusable stored values fall back to the default width', () => {
    for (const value of ['', 'wide', '-20', '0', 'NaN', 'Infinity']) {
        const page = new FakePage()
        visit(page, createStorage({ [STORAGE_KEY]: value }))
        assert.equal(page.sidebarWidth, DEFAULT_WIDTH, value)
    }
})

test('the handle works without browser storage', () => {
    const deny = () => {
        throw new Error('denied')
    }
    for (const storage of [
        null,
        { getItem: deny, setItem: deny, removeItem: deny }
    ]) {
        const page = new FakePage()
        visit(page, storage)

        page.drag(520, 620)
        assert.equal(page.sidebarWidth, 612)
        page.handle.send('dblclick')
        assert.equal(page.sidebarWidth, DEFAULT_WIDTH)
    }
})

test('a page without a sidebar needs no handle', () => {
    assert.doesNotThrow(
        () => new ViewerSidebarResizeController({ querySelector: () => null })
    )
})
