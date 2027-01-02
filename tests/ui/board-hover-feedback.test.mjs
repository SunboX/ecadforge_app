import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewScene3dControllerBinder } from '../../src/ui/AppViewScene3dControllerBinder.mjs'
import { BoardObjectEvents } from '../../src/ui/BoardObjectEvents.mjs'
import { BoardHoverFeedback } from '../../src/ui/BoardHoverFeedback.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/** @returns {object} A scene with the viewer's asynchronous cursor updates. */
function createScene() {
    const canvas = FakePage.mount('<canvas class="scene-3d__canvas"></canvas>')
    canvas.isConnected = true
    const page = canvas.ownerDocument
    const frames = []
    const calls = []
    page.defaultView.requestAnimationFrame = (action) => frames.push(action)
    new BoardHoverFeedback((cue) => calls.push(cue)).bind(page)
    return {
        canvas,
        calls,
        frames,
        /** Moves the mouse across the scene before the viewer picks a hit. */
        move(options = {}) {
            canvas.dispatch('pointermove', {
                isTrusted: true,
                pointerType: 'mouse',
                ...options
            })
        },
        /** Applies the viewer's pick result, then runs its observers. */
        frame(hit) {
            canvas.classList.toggle('is-over-component', hit)
            frames.splice(0).forEach((action) => action())
        }
    }
}

test('3D hovering follows the viewer’s next frame once per clickable region', () => {
    const scene = createScene()
    scene.move()
    scene.move()
    assert.equal(scene.frames.length, 1)
    assert.deepEqual(scene.calls, [])
    scene.frame(true)
    scene.move()
    scene.frame(true)
    assert.deepEqual(scene.calls, ['componentHover'])
    scene.move()
    scene.frame(false)
    scene.move()
    scene.frame(true)
    assert.deepEqual(scene.calls, ['componentHover', 'componentHover'])
    scene.canvas.dispatch('pointerout')
    scene.move()
    scene.frame(true)
    assert.equal(scene.calls.length, 3)
})

test('drag, touch, synthetic motion and scene redraws do not trigger 3D hover', () => {
    const scene = createScene()
    scene.move({ buttons: 1 })
    scene.move({ pointerType: 'touch' })
    scene.move({ pointerType: 'pen' })
    scene.move({ isTrusted: false })
    scene.canvas.dispatch('pointerup', {
        isTrusted: true,
        pointerType: 'mouse'
    })
    scene.frame(true)
    assert.deepEqual(scene.calls, [])
})

test('leaving or replacing the 3D canvas cancels an outstanding cue', () => {
    const scene = createScene()
    scene.move()
    scene.canvas.dispatch('pointerout')
    scene.frame(true)
    scene.move()
    scene.canvas.isConnected = false
    scene.frame(true)
    assert.deepEqual(scene.calls, [])
})

test('only direct component picks in the 3D viewport play a selection cue', () => {
    const content = FakePage.mount(
        '<div><div data-scene-3d-viewport></div></div>'
    )
    const viewport = content.querySelector('[data-scene-3d-viewport]')
    viewport.dispatchEvent = (event) =>
        viewport.dispatch(event.type, { detail: event.detail })
    const calls = []
    const changes = []
    const restored = []
    let pick
    new BoardHoverFeedback((cue) => calls.push(cue)).bind(content.ownerDocument)
    const controller = AppViewScene3dControllerBinder.attach({
        contentNode: content,
        selectedComponentKey: 'C1',
        onComponentSelectionChange: (selection) => changes.push(selection),
        /** Capture the viewer's direct selection hook separately from state updates. */
        createScene3dController(node, model, options) {
            pick = options.onComponentSelectionChange
            return { setSelectedComponent: (key) => restored.push(key) }
        }
    })
    controller.setSelectedComponent('C2')
    pick({ source: '3d-scene', componentKey: '' })
    pick({ source: 'sidebar', componentKey: 'R1' })
    assert.deepEqual(restored, ['C1', 'C2'])
    assert.deepEqual(calls, [])
    pick({ source: '3d-scene', componentKey: 'U1' })
    assert.deepEqual(calls, ['componentSelect'])
    assert.equal(changes.length, 3)
    assert.deepEqual(changes[2], { source: '3d-scene', componentKey: 'U1' })
})

test('adjacent picks keep their distinct identities inside the board view', () => {
    const node = new EventTarget()
    const picks = new BoardObjectEvents(node)
    const details = []
    node.addEventListener('pcb-object-hover', ({ detail }) =>
        details.push(detail)
    )
    const mouse = { isTrusted: true }
    picks.hover(mouse, null, { netName: 'A', netKey: 'n1' })
    picks.hover(mouse, null, { netName: 'A', netKey: 'n1' })
    picks.hover(mouse, null, { netName: 'A', netKey: 'n2' })
    picks.hover(mouse, { componentKey: 'n2' }, { netName: 'A' })
    picks.hover(mouse, { componentKey: 'n2' }, { netName: 'B' })
    picks.hover(mouse, { componentKey: 'n3' }, null)
    assert.deepEqual(details, ['net', 'net', 'component', 'component'])
})
