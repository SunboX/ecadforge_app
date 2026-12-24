import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgViewportPresenter } from '../../src/ui/SvgViewportPresenter.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const LONG_PAUSE_MS = 10_000
const REST_PAUSE_MS = 200
const HEAVY_CONTENT = '<path d="M0 0"/>'.repeat(2001)
const BOX = { left: 100, top: 50, width: 800, height: 400 }

/**
 * Creates a drawing in its panel.
 * @param {string} content Content of the SVG.
 * @returns {{ stage: any, svg: any, reads: () => number }}
 */
const createDrawing = (content) => {
    const stage = FakePage.mount(
        `<section class="svg-panel"><svg viewBox="0 0 80 40">${content}</svg></section>`
    )
    const svg = stage.firstElementChild
    let reads = 0
    svg.getBoundingClientRect = () => {
        reads += 1
        return { ...BOX }
    }
    stage.box = BOX
    svg.computedStyle = {
        backgroundColor: 'rgb(1, 2, 3)',
        borderRadius: '8px',
        borderLeftWidth: '1px',
        borderTopWidth: '1px',
        borderRightWidth: '1px',
        borderBottomWidth: '1px',
        borderTopColor: 'rgb(4, 5, 6)',
        boxShadow: 'none'
    }
    return { stage, svg, reads: () => reads }
}

/**
 * Gives a drawing and its panel another place in the window.
 * @param {{ stage: any, svg: any }} drawing Drawing in its panel.
 * @param {{ left: number, top: number, width: number, height: number }} box New place.
 * @returns {void}
 */
const resize = ({ stage, svg }, box) => {
    stage.box = box
    svg.getBoundingClientRect = () => ({ ...box })
}

/**
 * Tells where a point of the drawing is in the window at the moment.
 * @param {any} svg SVG with its viewBox and its transform.
 * @param {{ x: number, y: number }} point Point in the drawing.
 * @param {{ width: number, height: number }} [box] Size of the drawing.
 * @returns {number[]}
 */
const placeOf = (svg, point, box = BOX) => {
    const [x, y, width, height] = svg
        .getAttribute('viewBox')
        .split(' ')
        .map(Number)
    // The drawing lies inside of the border.
    const inner = { width: box.width - 2, height: box.height - 2 }
    const drawnScale = Math.min(inner.width / width, inner.height / height)
    const left =
        1 + (inner.width - width * drawnScale) / 2 + (point.x - x) * drawnScale
    const top =
        1 +
        (inner.height - height * drawnScale) / 2 +
        (point.y - y) * drawnScale
    const [, moveX, moveY, scale] =
        /^translate\((.+)px, (.+)px\) scale\((.+)\)$/.exec(
            svg.style.transform
        ) || [null, 0, 0, 1]
    return [left * scale + Number(moveX), top * scale + Number(moveY)].map(
        (value) => Number(value.toFixed(2))
    )
}

/**
 * Creates a viewBox.
 * @param {number} x Left edge.
 * @param {number} y Upper edge.
 * @param {number} width Width.
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
const part = (x, y, width) => ({ x, y, width, height: width / 2 })

test('SvgViewportPresenter draws every step of a light drawing', () => {
    const { stage, svg } = createDrawing('<path d="M0 0"/>'.repeat(20))
    const drawn = []
    const presenter = new SvgViewportPresenter(svg, {
        onDraw: () => drawn.push(svg.getAttribute('viewBox'))
    })

    presenter.show(part(0, 0, 80))
    presenter.move(part(1, 2, 70))
    presenter.move(part(1.23456789, 2, 60))

    assert.deepEqual(drawn, ['0 0 80 40', '1 2 70 35', '1.2346 2 60 30'])
    assert.equal(presenter.isMoving, false)
    assert.equal(svg.getAttribute('style'), null)
    assert.equal(stage.getAttribute('style'), null)
    presenter.dispose()
})

test('SvgViewportPresenter moves the picture of a heavy drawing', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { stage, svg } = createDrawing(HEAVY_CONTENT)
    let drawn = 0
    const presenter = new SvgViewportPresenter(svg, {
        onDraw: () => (drawn += 1)
    })
    presenter.show(part(0, 0, 80))

    presenter.move(part(0, 0, 78))
    assert.equal(svg.getAttribute('viewBox'), '0 0 78 39')
    assert.equal(svg.style.willChange, 'transform')
    assert.equal(stage.style.overflow, 'hidden')
    assert.equal(stage.style.backgroundColor, 'rgb(1, 2, 3)')
    assert.equal(stage.style.boxShadow, 'inset 0 0 0 1px rgb(4, 5, 6)')

    const drawnBefore = drawn
    presenter.move(part(3, 4, 60))
    assert.equal(svg.getAttribute('viewBox'), '0 0 78 39')
    assert.equal(presenter.isMoving, true)
    assert.equal(drawn, drawnBefore)

    t.mock.timers.tick(REST_PAUSE_MS)
    assert.equal(svg.getAttribute('viewBox'), '3 4 60 30')
    assert.equal(svg.style.transform, '')
    assert.equal(presenter.isMoving, false)
    assert.equal(drawn, drawnBefore + 1)
    assert.equal(svg.style.willChange, 'transform')

    t.mock.timers.tick(LONG_PAUSE_MS)
    assert.equal(svg.getAttribute('style'), '')
    assert.equal(stage.getAttribute('style'), '')
    presenter.dispose()
})

test('SvgViewportPresenter shows a moved picture where it will be drawn', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    for (const target of [
        part(3, 4, 78),
        part(-20, 7, 78),
        part(10, 12, 50),
        part(-30, -20, 140),
        { x: 2, y: 3, width: 60, height: 20 }
    ]) {
        const { svg } = createDrawing(HEAVY_CONTENT)
        const presenter = new SvgViewportPresenter(svg)
        presenter.show(part(0, 0, 80))
        presenter.move(part(0, 0, 78))
        presenter.move(target)
        const points = [
            { x: 0, y: 0 },
            { x: 33, y: 11 },
            { x: 80, y: 40 }
        ]
        const moved = points.map((point) => placeOf(svg, point))

        assert.equal(presenter.isMoving, true)
        presenter.settle()
        assert.equal(presenter.isMoving, false)
        assert.deepEqual(
            points.map((point) => placeOf(svg, point)),
            moved
        )
        presenter.dispose()
    }
})

test('SvgViewportPresenter draws a picture anew before it gets coarse', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { svg } = createDrawing(HEAVY_CONTENT)
    const presenter = new SvgViewportPresenter(svg)
    presenter.show(part(0, 0, 80))
    presenter.move(part(0, 0, 80))

    presenter.move(part(0, 0, 41))
    assert.equal(svg.getAttribute('viewBox'), '0 0 80 40')
    presenter.move(part(0, 0, 39))
    assert.equal(svg.getAttribute('viewBox'), '0 0 39 19.5')
    presenter.move(part(0, 0, 77))
    assert.equal(svg.getAttribute('viewBox'), '0 0 39 19.5')
    presenter.move(part(0, 0, 79))
    assert.equal(svg.getAttribute('viewBox'), '0 0 79 39.5')
    presenter.dispose()
})

test('SvgViewportPresenter draws what cannot be moved as a picture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const steps = [part(0, 0, 78), part(1, 0, 76), part(2, 0, 74)]
    const run = ({ svg }, options) => {
        const presenter = new SvgViewportPresenter(svg, options)
        presenter.show(part(0, 0, 80))
        const states = steps.map((step) => {
            presenter.move(step)
            return presenter.isMoving
        })
        presenter.dispose()
        return states
    }
    const other = createDrawing(HEAVY_CONTENT)
    other.stage.box = { ...BOX, height: 500 }

    assert.deepEqual(run(createDrawing(HEAVY_CONTENT)), [false, true, true])
    assert.deepEqual(
        run(createDrawing(HEAVY_CONTENT), { canMovePicture: () => false }),
        [false, false, false]
    )
    // The parent could not cut the picture off in its place.
    assert.deepEqual(run(other), [false, false, false])
})

test('SvgViewportPresenter follows a drawing to another size', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const drawing = createDrawing(HEAVY_CONTENT)
    const { svg } = drawing
    const presenter = new SvgViewportPresenter(svg)
    const box = { left: 300, top: 90, width: 500, height: 330 }
    const point = { x: 33, y: 11 }
    presenter.show(part(0, 0, 80))
    presenter.move(part(0, 0, 78))
    presenter.move(part(3, 4, 60))
    t.mock.timers.tick(REST_PAUSE_MS)
    assert.equal(svg.style.willChange, 'transform')

    // The next gesture begins while the drawing still has its own layer.
    resize(drawing, box)
    presenter.geometry(part(3, 4, 60))
    presenter.move(part(5, 6, 50))
    const moved = placeOf(svg, point, box)

    assert.equal(presenter.isMoving, true)
    presenter.settle()
    assert.deepEqual(placeOf(svg, point, box), moved)
    presenter.dispose()
})

test('SvgViewportPresenter draws a picture anew when its size changes', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const drawing = createDrawing(HEAVY_CONTENT)
    const { svg } = drawing
    const observers = []
    svg.ownerDocument.defaultView.ResizeObserver = class {
        targets = []
        constructor(notify) {
            this.notify = notify
            observers.push(this)
        }
        observe(target) {
            this.targets.push(target)
        }
        disconnect() {
            this.targets = []
        }
    }
    const presenter = new SvgViewportPresenter(svg)
    const [observer] = observers
    assert.equal(observers.length, 1)
    assert.equal(observer.targets.length === 1 && observer.targets[0], svg)
    presenter.show(part(0, 0, 80))
    presenter.move(part(0, 0, 78))
    presenter.move(part(3, 4, 60))

    // Browsers tell the size once when they begin to observe it.
    observer.notify()
    assert.equal(presenter.isMoving, true)

    resize(drawing, { left: 0, top: 0, width: 400, height: 200 })
    observer.notify()
    assert.equal(presenter.isMoving, false)
    assert.equal(svg.getAttribute('viewBox'), '3 4 60 30')
    assert.equal(presenter.geometry(part(0, 0, 80)).scaleX, 5)

    presenter.dispose()
    assert.equal(observer.targets.length, 0)
})

test('SvgViewportPresenter knows whose room lies beside a picture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const drawing = createDrawing(HEAVY_CONTENT)
    const presenter = new SvgViewportPresenter(drawing.svg)
    assert.equal(presenter.fillsParent, true)

    resize(drawing, BOX)
    drawing.stage.box = { ...BOX, height: 500 }
    assert.equal(presenter.fillsParent, false)
    presenter.dispose()
})

test('SvgViewportPresenter counts embedded pictures as heavy', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { svg } = createDrawing('<image href="data:,"/>')
    const presenter = new SvgViewportPresenter(svg)
    presenter.show(part(0, 0, 80))
    presenter.move(part(0, 0, 78))
    presenter.move(part(0, 0, 76))

    assert.equal(presenter.isMoving, true)
    presenter.dispose()
    assert.equal(svg.getAttribute('viewBox'), '0 0 76 38')
    assert.equal(svg.getAttribute('style'), '')
})

test('SvgViewportPresenter reads the place of a drawing once per gesture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { svg, reads } = createDrawing('')
    const presenter = new SvgViewportPresenter(svg)
    const geometry = () => presenter.geometry(part(0, 0, 80))

    assert.deepEqual(geometry(), {
        left: 100,
        top: 50,
        scaleX: 10,
        scaleY: 10
    })
    geometry()
    assert.equal(reads(), 1)

    t.mock.timers.tick(REST_PAUSE_MS)
    geometry()
    assert.equal(reads(), 2)
    presenter.settle()
    geometry()
    assert.equal(reads(), 3)
    presenter.dispose()
})
