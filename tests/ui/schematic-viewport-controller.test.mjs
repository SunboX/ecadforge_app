import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicViewportController } from '../../src/ui/SchematicViewportController.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/**
 * Minimal event target used by viewport controller tests.
 */
class FakeEventTarget {
    /** @type {Map<string, Set<(event: any) => void>>} */
    #listeners

    constructor() {
        this.#listeners = new Map()
    }

    /**
     * Registers one listener.
     * @param {string} type
     * @param {(event: any) => void} listener
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) {
            this.#listeners.set(type, new Set())
        }
        this.#listeners.get(type)?.add(listener)
    }

    /**
     * Removes one listener.
     * @param {string} type
     * @param {(event: any) => void} listener
     * @returns {void}
     */
    removeEventListener(type, listener) {
        this.#listeners.get(type)?.delete(listener)
    }

    /**
     * Dispatches one synthetic event to all listeners.
     * @param {string} type
     * @param {Record<string, any>} [event]
     * @returns {void}
     */
    dispatch(type, event = {}) {
        const payload = { ...event, type, currentTarget: this, target: this }
        const listeners = [...(this.#listeners.get(type) || [])]
        listeners.forEach((listener) => listener(payload))
    }

    /**
     * Returns the listener count for one event type.
     * @param {string} type
     * @returns {number}
     */
    getListenerCount(type) {
        return this.#listeners.get(type)?.size || 0
    }
}

/**
 * Minimal token list used for class assertions.
 */
class FakeClassList {
    /** @type {Set<string>} */
    #tokens

    constructor(initialTokens = []) {
        this.#tokens = new Set(initialTokens)
    }

    /**
     * Adds class tokens.
     * @param {...string} tokens
     * @returns {void}
     */
    add(...tokens) {
        tokens.forEach((token) => this.#tokens.add(token))
    }

    /**
     * Removes class tokens.
     * @param {...string} tokens
     * @returns {void}
     */
    remove(...tokens) {
        tokens.forEach((token) => this.#tokens.delete(token))
    }

    /**
     * Returns true when the class token exists.
     * @param {string} token
     * @returns {boolean}
     */
    contains(token) {
        return this.#tokens.has(token)
    }
}

/**
 * Minimal fake document event target.
 */
class FakeDocument extends FakeEventTarget {}

/**
 * Minimal SVG element used by viewport controller tests.
 */
class FakeSvgElement extends FakeEventTarget {
    /** @type {Map<string, string>} */
    #attributes

    /** @type {{ left: number, top: number, width: number, height: number }} */
    #rect

    /** @type {number} */
    #rectReadCount

    /**
     * @param {{
     * viewBox: string,
     * rect: { left: number, top: number, width: number, height: number },
     * ownerDocument?: FakeDocument
     * }} options
     */
    constructor(options) {
        super()
        this.#attributes = new Map([['viewBox', options.viewBox]])
        this.#rect = options.rect
        this.#rectReadCount = 0
        this.ownerDocument = options.ownerDocument || new FakeDocument()
        this.classList = new FakeClassList(['schematic-svg'])
    }

    /**
     * Returns the number of client-box reads.
     * @returns {number}
     */
    get rectReadCount() {
        return this.#rectReadCount
    }

    /**
     * Returns one attribute value.
     * @param {string} name
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * Sets one attribute value.
     * @param {string} name
     * @param {string} value
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
    }

    /**
     * Returns the fake SVG client box.
     * @returns {{ left: number, top: number, width: number, height: number }}
     */
    getBoundingClientRect() {
        this.#rectReadCount += 1
        return this.#rect
    }
}

/**
 * Verifies wheel zoom keeps the same document point under the cursor.
 */
test('SchematicViewportController keeps the cursor point stable while zooming', () => {
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('wheel', {
        deltaY: -100,
        clientX: 100,
        clientY: 50,
        preventDefault() {}
    })

    assert.equal(svg.getAttribute('viewBox'), '1.5 0.75 194 97')

    controller.dispose()
})

/**
 * Verifies zooming cannot shrink the camera below the configured minimum.
 */
test('SchematicViewportController clamps zoom-in to the minimum viewBox size', () => {
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const controller = new SchematicViewportController(svg)

    for (let index = 0; index < 100; index += 1) {
        svg.dispatch('wheel', {
            deltaY: -100,
            clientX: 200,
            clientY: 100,
            preventDefault() {}
        })
    }

    assert.equal(svg.getAttribute('viewBox'), '95 47.5 10 5')

    controller.dispose()
})

/**
 * Verifies programmatic focus pans to SVG-space bounds without changing zoom.
 */
test('SchematicViewportController centers document bounds', () => {
    const svg = new FakeSvgElement({
        viewBox: '100 100 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const controller = new SchematicViewportController(svg)

    controller.centerBounds({ x: 20, y: 30, width: 10, height: 10 })

    assert.equal(svg.getAttribute('viewBox'), '-75 -15 200 100')

    controller.dispose()
})

/**
 * Verifies optional animated focus interpolates through animation frames.
 */
test('SchematicViewportController animates focused document bounds', () => {
    const previousRequestAnimationFrame = globalThis.requestAnimationFrame
    const previousCancelAnimationFrame = globalThis.cancelAnimationFrame
    const frames = []
    globalThis.requestAnimationFrame = (callback) => {
        frames.push(callback)
        return frames.length
    }
    globalThis.cancelAnimationFrame = () => {}
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const controller = new SchematicViewportController(svg)

    try {
        controller.focusBounds(
            { x: 20, y: 30, width: 10, height: 10 },
            { animate: true, animationDurationMs: 120, paddingFactor: 2 }
        )

        assert.ok(frames.length > 0)
        while (frames.length) {
            frames.shift()(1000000)
        }
        assert.equal(svg.getAttribute('viewBox'), '5 25 40 20')
    } finally {
        controller.dispose()
        globalThis.requestAnimationFrame = previousRequestAnimationFrame
        globalThis.cancelAnimationFrame = previousCancelAnimationFrame
    }
})

/**
 * Focuses bounds on a made-up sheet and returns the resulting viewBox.
 * @param {{ x: number, y: number, width: number, height: number }} bounds Bounds to focus.
 * @param {{ viewBox?: string, defaultViewBox?: string, paddingFactor?: number }} [options] Sheet and focus options.
 * @returns {string | null}
 */
function focusOnSheet(bounds, options = {}) {
    const svg = new FakeSvgElement({
        viewBox: options.viewBox || '0 0 400 200',
        rect: { left: 0, top: 0, width: 800, height: 400 }
    })
    const controller = new SchematicViewportController(svg, {
        defaultViewBox: options.defaultViewBox
    })
    controller.focusBounds(bounds, { paddingFactor: options.paddingFactor })
    controller.dispose()
    return svg.getAttribute('viewBox')
}

/**
 * Verifies a small part is still enlarged with some room around it.
 */
test('SchematicViewportController zooms to small bounds', () => {
    assert.equal(
        focusOnSheet({ x: 100, y: 50, width: 20, height: 10 }),
        '30 15 160 80'
    )
})

/**
 * Verifies a large part never shrinks the drawing below its fitted size.
 */
test('SchematicViewportController shows the whole drawing for large bounds', () => {
    const wide = { x: 40, y: 80, width: 120, height: 10 }
    const tall = { x: 300, y: 20, width: 10, height: 150 }

    assert.equal(focusOnSheet(wide), '0 0 400 200')
    assert.equal(focusOnSheet(tall), '0 0 400 200')
    assert.equal(focusOnSheet(wide, { paddingFactor: 4 }), '0 0 400 200')
    assert.equal(
        focusOnSheet(wide, {
            viewBox: '10 10 40 20',
            defaultViewBox: '-20 -10 400 200'
        }),
        '-20 -10 400 200'
    )
})

/**
 * Verifies parts beside the fitted drawing are shown without needless room.
 */
test('SchematicViewportController reaches bounds beside the drawing', () => {
    assert.equal(
        focusOnSheet({ x: 500, y: 80, width: 100, height: 40 }),
        '350 0 400 200'
    )
    assert.equal(
        focusOnSheet({ x: -100, y: 0, width: 600, height: 200 }),
        '-100 -50 600 300'
    )
})

/**
 * Verifies callers can restore the original fitted SVG viewBox.
 */
test('SchematicViewportController resets to the default viewBox', () => {
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const controller = new SchematicViewportController(svg)

    controller.centerBounds({ x: 20, y: 30, width: 10, height: 10 })
    controller.resetViewBox()

    assert.equal(svg.getAttribute('viewBox'), '0 0 200 100')

    controller.dispose()
})

/**
 * Verifies marks with a fixed size on the screen can follow every zoom.
 */
test('SchematicViewportController reports every new viewBox', () => {
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 }
    })
    const seen = []
    const controller = new SchematicViewportController(svg, {
        onViewBoxChange: () => seen.push(svg.getAttribute('viewBox'))
    })
    const before = seen.length

    controller.centerBounds({ x: 20, y: 30, width: 10, height: 10 })
    assert.equal(seen.length, before + 1)
    assert.equal(seen.at(-1), svg.getAttribute('viewBox'))
    assert.notEqual(seen.at(-1), '0 0 200 100')

    controller.resetViewBox()
    assert.equal(seen.at(-1), '0 0 200 100')

    controller.dispose()
})

/**
 * Verifies drag panning updates the viewBox and toggles the panning class.
 */
test('SchematicViewportController pans while the primary mouse button is held', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('mousedown', {
        button: 0,
        clientX: 200,
        clientY: 100,
        preventDefault() {}
    })

    assert.equal(svg.classList.contains('is-panning'), true)

    ownerDocument.dispatch('mousemove', {
        buttons: 1,
        clientX: 240,
        clientY: 120,
        preventDefault() {}
    })

    assert.equal(svg.getAttribute('viewBox'), '-20 -10 200 100')

    ownerDocument.dispatch('mouseup', { button: 0 })

    assert.equal(svg.classList.contains('is-panning'), false)

    controller.dispose()
})

/**
 * Verifies one stable client-box measurement is reused throughout a drag.
 */
test('SchematicViewportController measures viewport geometry once per drag', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('mousedown', {
        button: 0,
        clientX: 200,
        clientY: 100,
        preventDefault() {}
    })
    ownerDocument.dispatch('mousemove', {
        buttons: 1,
        clientX: 220,
        clientY: 110,
        preventDefault() {}
    })
    ownerDocument.dispatch('mousemove', {
        buttons: 1,
        clientX: 240,
        clientY: 120,
        preventDefault() {}
    })

    assert.equal(svg.rectReadCount, 1)

    controller.dispose()
})

/**
 * Verifies fitted SVG content tracks the mouse by visual pixels even when
 * preserveAspectRatio creates a letterboxed rendered area.
 */
test('SchematicViewportController pans fitted content at pointer speed', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 400 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('mousedown', {
        button: 0,
        clientX: 200,
        clientY: 200,
        preventDefault() {}
    })

    ownerDocument.dispatch('mousemove', {
        buttons: 1,
        clientX: 240,
        clientY: 240,
        preventDefault() {}
    })

    assert.equal(svg.getAttribute('viewBox'), '-20 -20 200 100')

    controller.dispose()
})

/**
 * Verifies one-finger touch dragging pans the viewport on mobile screens.
 */
test('SchematicViewportController pans with one-finger touch dragging', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('touchstart', {
        touches: [{ clientX: 200, clientY: 100 }],
        preventDefault() {}
    })

    svg.dispatch('touchmove', {
        touches: [{ clientX: 240, clientY: 120 }],
        preventDefault() {}
    })

    assert.equal(svg.getAttribute('viewBox'), '-20 -10 200 100')

    svg.dispatch('touchend', { touches: [] })

    controller.dispose()
})

/**
 * Verifies two-finger pinching zooms around the gesture midpoint.
 */
test('SchematicViewportController zooms with two-finger pinch gestures', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('touchstart', {
        touches: [
            { clientX: 150, clientY: 100 },
            { clientX: 250, clientY: 100 }
        ],
        preventDefault() {}
    })

    svg.dispatch('touchmove', {
        touches: [
            { clientX: 100, clientY: 100 },
            { clientX: 300, clientY: 100 }
        ],
        preventDefault() {}
    })

    assert.equal(svg.getAttribute('viewBox'), '50 25 100 50')

    svg.dispatch('touchend', { touches: [] })

    controller.dispose()
})

/**
 * Verifies active panning toggles a document-level scroll lock hook so the
 * page cannot scroll at the same time.
 */
test('SchematicViewportController locks document scrolling while dragging', () => {
    const ownerDocument = new FakeDocument()
    ownerDocument.documentElement = {
        classList: new FakeClassList()
    }
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    svg.dispatch('mousedown', {
        button: 0,
        clientX: 200,
        clientY: 100,
        preventDefault() {}
    })

    assert.equal(
        ownerDocument.documentElement.classList.contains(
            'is-schematic-panning'
        ),
        true
    )

    ownerDocument.dispatch('mouseup', { button: 0 })

    assert.equal(
        ownerDocument.documentElement.classList.contains(
            'is-schematic-panning'
        ),
        false
    )

    controller.dispose()
})

/**
 * Verifies cleanup removes all bound listeners.
 */
test('SchematicViewportController removes bound listeners on dispose', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 200 100',
        rect: { left: 0, top: 0, width: 400, height: 200 },
        ownerDocument
    })
    const controller = new SchematicViewportController(svg)

    controller.dispose()

    assert.equal(svg.getListenerCount('wheel'), 0)
    assert.equal(svg.getListenerCount('mousedown'), 0)
    assert.equal(svg.getListenerCount('touchstart'), 0)
    assert.equal(svg.getListenerCount('touchmove'), 0)
    assert.equal(svg.getListenerCount('touchend'), 0)
    assert.equal(svg.getListenerCount('touchcancel'), 0)
    assert.equal(ownerDocument.getListenerCount('mousemove'), 0)
    assert.equal(ownerDocument.getListenerCount('mouseup'), 0)
})

/**
 * Verifies a press on the drawing takes the keyboard from a search field.
 */
test('SchematicViewportController releases the focus of a field', () => {
    const ownerDocument = new FakeDocument()
    const svg = new FakeSvgElement({
        viewBox: '0 0 1000 500',
        rect: { left: 0, top: 0, width: 100, height: 50 },
        ownerDocument
    })
    let released = 0
    ownerDocument.activeElement = { blur: () => (released += 1) }
    const controller = new SchematicViewportController(svg)

    svg.dispatch('mousedown', { button: 2, clientX: 10, clientY: 10 })
    assert.equal(released, 0)
    svg.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 })
    assert.equal(released, 1)

    const touch = { identifier: 1, clientX: 10, clientY: 10 }
    svg.dispatch('touchstart', { touches: [touch] })
    assert.equal(released, 1)
    svg.dispatch('touchend', { touches: [] })
    assert.equal(released, 2)
    controller.dispose()
})

/**
 * Creates a drawing that is moved as a picture, because it holds an image.
 * @returns {{ stage: any, svg: any, page: any, controller: SchematicViewportController }}
 */
const createPicture = () => {
    const stage = FakePage.mount(
        '<div><svg viewBox="0 0 100 100"><image/></svg></div>'
    )
    const svg = stage.firstElementChild
    stage.box = svg.box = { left: 0, top: 0, width: 400, height: 400 }
    const controller = new SchematicViewportController(svg)
    return { stage, svg, page: stage.ownerDocument, controller }
}

/**
 * Verifies a finger beside a reduced picture keeps its gesture when the
 * drawing is back in its place.
 */
test('SchematicViewportController keeps fingers that rest beside a picture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { stage, svg, page, controller } = createPicture()
    const finger = (clientX) => ({ clientX, clientY: 200 })
    svg.dispatch('touchstart', { touches: [finger(140), finger(260)] })
    for (const step of [8, 16, 24]) {
        svg.dispatch('touchmove', {
            touches: [finger(140 + step), finger(260 - step)]
        })
    }
    assert.equal(controller.isMoving, true)

    // The second finger is lifted and set down again beside the picture.
    svg.dispatch('touchend', { touches: [finger(164)] })
    stage.dispatch('touchstart', { touches: [finger(164), finger(390)] })
    t.mock.timers.tick(200)
    assert.equal(controller.isMoving, false)
    svg.dispatch('touchend', { touches: [finger(390)] })
    const [x] = svg.getAttribute('viewBox').split(' ').map(Number)
    stage.dispatch('touchmove', { touches: [finger(350)] })
    stage.dispatch('touchend', { touches: [] })

    const [nextX, , width] = svg.getAttribute('viewBox').split(' ').map(Number)
    assert.ok(Math.abs(nextX - x - (40 * width) / 400) < 0.001)
    assert.equal(page.documentElement.getAttribute('class') || '', '')
    controller.dispose()
})

/**
 * Verifies a trackpad gesture beside a reduced picture goes on, although the
 * browser sends all of its steps to the parent of the drawing.
 */
test('SchematicViewportController follows a trackpad beside a picture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { stage, svg, controller } = createPicture()
    let prevented = 0
    const step = (target) => {
        target.dispatch('wheel', {
            deltaY: 1,
            clientX: 200,
            clientY: 200,
            preventDefault: () => (prevented += 1)
        })
    }
    // The drawing gives its layer back some time after it came to rest.
    const rest = () => {
        t.mock.timers.tick(1000)
        t.mock.timers.tick(10_000)
        assert.equal(svg.getAttribute('style'), '')
    }
    for (let count = 0; count < 5; count += 1) step(svg)
    assert.equal(controller.isMoving, true)

    step(stage)
    rest()
    const before = Number(svg.getAttribute('viewBox').split(' ')[2])
    for (let count = 0; count < 3; count += 1) step(stage)
    rest()

    assert.equal(prevented, 9)
    const after = Number(svg.getAttribute('viewBox').split(' ')[2])
    assert.ok(Math.abs(after / before - 0.97 ** -3) < 0.001)

    // Room around a drawing that does not fill its parent stays with the page.
    stage.box = { left: 0, top: 0, width: 400, height: 700 }
    step(stage)
    assert.equal(prevented, 9)
    controller.dispose()
})
