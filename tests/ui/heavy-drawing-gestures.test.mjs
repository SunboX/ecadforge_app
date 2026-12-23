import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicViewportController } from '../../src/ui/SchematicViewportController.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const REST_PAUSE_MS = 200
const BOX = { left: 0, top: 0, width: 800, height: 400 }

/**
 * Shows a drawing that takes too long to be drawn for every step.
 * @param {object} [options] Options of the controller.
 * @returns {{ page: FakePage, stage: any, svg: any, controller: SchematicViewportController, viewBox: () => number[] }}
 */
const showHeavyDrawing = (options = {}) => {
    const stage = FakePage.mount(
        '<div><svg viewBox="0 0 80 40"><g class="part">' +
            '<path d="M0 0"/>'.repeat(3001) +
            '</g></svg></div>'
    )
    const svg = stage.firstElementChild
    stage.box = svg.box = BOX
    svg.computedStyle = {}
    return {
        page: stage.ownerDocument,
        stage,
        svg,
        controller: new SchematicViewportController(svg, options),
        viewBox: () => svg.getAttribute('viewBox').split(' ').map(Number)
    }
}

const at = (clientX, clientY, more = {}) => ({
    clientX,
    clientY,
    button: 0,
    buttons: 1,
    ...more
})
const zoomOut = (clientX, clientY) => at(clientX, clientY, { deltaY: 1 })
const touch = (...points) => ({
    touches: points.map(([clientX, clientY]) => ({ clientX, clientY }))
})

test('A dragged heavy drawing is drawn when it is released', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, svg, controller, viewBox } = showHeavyDrawing()

    svg.querySelector('.part').dispatch('mousedown', at(400, 200))
    page.body.dispatch('mousemove', at(410, 200))
    page.body.dispatch('mousemove', at(500, 240))
    assert.equal(controller.isMoving, true)
    assert.deepEqual(viewBox(), [-1, 0, 80, 40])

    page.body.dispatch('mouseup', at(500, 240))

    // A click that follows meets the drawing where it is seen.
    assert.equal(controller.isMoving, false)
    assert.deepEqual(viewBox(), [-10, -4, 80, 40])
    assert.equal(svg.style.transform, '')
    controller.dispose()
})

test('A press ends the movement of an earlier gesture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { svg, controller, viewBox } = showHeavyDrawing()
    svg.dispatch('wheel', at(0, 0, { deltaY: -1 }))
    svg.dispatch('wheel', at(0, 0, { deltaY: -1 }))
    assert.equal(controller.isMoving, true)

    svg.dispatch('mousedown', at(100, 100))

    assert.equal(controller.isMoving, false)
    assert.deepEqual(viewBox(), [0, 0, 75.272, 37.636])
    controller.dispose()
})

test('The room beside a reduced picture takes part in the gesture', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { stage, svg, controller, viewBox } = showHeavyDrawing()

    const assertSteps = (count) => {
        t.mock.timers.tick(REST_PAUSE_MS)
        assert.ok(Math.abs(viewBox()[2] - 80 / 0.97 ** count) < 1e-3)
    }

    svg.dispatch('wheel', zoomOut(400, 200))
    svg.dispatch('wheel', zoomOut(400, 200))
    assert.equal(controller.isMoving, true)
    stage.dispatch('wheel', zoomOut(400, 200))
    assertSteps(3)

    // A gesture on a trackpad keeps its first target, although the drawing
    // covers the room again.
    stage.dispatch('wheel', zoomOut(400, 200))
    assertSteps(4)

    // A step on the drawing reaches the parent as well and counts once.
    svg.dispatch('wheel', zoomOut(400, 200))
    svg.dispatch('wheel', zoomOut(400, 200))
    assertSteps(6)
    controller.dispose()
})

test('A finger moves a heavy drawing until it is lifted', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { svg, controller, viewBox } = showHeavyDrawing()

    svg.dispatch('touchstart', touch([400, 200]))
    svg.dispatch('touchmove', touch([390, 200]))
    svg.dispatch('touchmove', touch([300, 180]))
    assert.equal(controller.isMoving, true)
    svg.dispatch('touchend', touch())

    assert.equal(controller.isMoving, false)
    assert.deepEqual(viewBox(), [10, 2, 80, 40])
    controller.dispose()
})

test('A drawing that is replaced during a gesture keeps the last step', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { stage, svg, controller, viewBox } = showHeavyDrawing()
    svg.dispatch('mousedown', at(400, 200))
    svg.ownerDocument.body.dispatch('mousemove', at(410, 200))
    svg.ownerDocument.body.dispatch('mousemove', at(480, 200))

    controller.dispose()

    assert.deepEqual(viewBox(), [-8, 0, 80, 40])
    assert.equal(svg.getAttribute('style') || '', '')
    assert.equal(stage.getAttribute('style') || '', '')
    assert.equal(svg.listenerCount, 0)
    assert.equal(stage.listenerCount, 0)
    assert.equal(svg.ownerDocument.listenerCount, 0)
    t.mock.timers.tick(10_000)
    assert.deepEqual(viewBox(), [-8, 0, 80, 40])
})

test('Every step is drawn while a picture would not be good enough', () => {
    const drawn = []
    const { svg, controller } = showHeavyDrawing({
        canMovePicture: () => false,
        onViewBoxChange: () => drawn.push(true)
    })
    drawn.length = 0

    svg.dispatch('wheel', zoomOut(400, 200))
    svg.dispatch('wheel', zoomOut(400, 200))

    assert.equal(drawn.length, 2)
    assert.equal(controller.isMoving, false)
    controller.dispose()
})

test('Reset and limits refer to the whole sheet after a restored view', () => {
    const { svg, controller, viewBox } = showHeavyDrawing({
        defaultViewBox: '-100 -50 400 200',
        canMovePicture: () => false
    })
    assert.deepEqual(viewBox(), [0, 0, 80, 40])

    for (let step = 0; step < 200; step += 1) {
        svg.dispatch('wheel', zoomOut(400, 200))
    }
    assert.deepEqual(viewBox().slice(2), [1600, 800])

    controller.resetViewBox()
    assert.deepEqual(viewBox(), [-100, -50, 400, 200])
    controller.dispose()
})
