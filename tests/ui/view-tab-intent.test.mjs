import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewTabIntent } from '../../src/ui/ViewTabIntent.mjs'

/**
 * Creates tabs whose events can be sent by hand.
 * @param {any} t Test context.
 * @returns {{ views: string[], send: (type: string, view: string, details?: object) => void, wait: (time: number) => void }}
 */
function createTabs(t) {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const listeners = new Map()
    const views = []
    ViewTabIntent.bind(
        { addEventListener: (type, listener) => listeners.set(type, listener) },
        (viewName) => views.push(viewName)
    )
    return {
        views,
        send: (type, view, details = {}) =>
            listeners.get(type)({
                target: {
                    closest: (selector) =>
                        view && selector === '[data-view]'
                            ? { getAttribute: () => view }
                            : null
                },
                pointerType: 'mouse',
                ...details
            }),
        wait: (time) => t.mock.timers.tick(time)
    }
}

test('a pointer that rests on a tab is about to open its view', (t) => {
    const { views, send, wait } = createTabs(t)
    send('pointerover', '3d')
    wait(60)
    assert.deepEqual(views, [])
    wait(20)
    assert.deepEqual(views, ['3d'])
})

test('a pointer that passes the tabs opens nothing', (t) => {
    const { views, send, wait } = createTabs(t)
    send('pointerover', 'pcb')
    wait(30)
    send('pointerover', '3d')
    wait(30)
    send('pointerover', '')
    wait(100)
    send('pointerover', '3d')
    wait(30)
    send('pointerleave', '')
    wait(100)
    assert.deepEqual(views, [])
})

test('pressing a tab counts at once, with a finger too', (t) => {
    const { views, send, wait } = createTabs(t)
    send('pointerover', '3d', { pointerType: 'touch' })
    wait(200)
    assert.deepEqual(views, [])
    send('pointerdown', '3d', { pointerType: 'touch', button: 0 })
    assert.deepEqual(views, ['3d'])
    send('pointerdown', 'bom', { button: 2 })
    send('pointerdown', '', { button: 0 })
    wait(200)
    assert.deepEqual(views, ['3d'])
})

test('the keyboard reaches a tab as well', (t) => {
    const { views, send, wait } = createTabs(t)
    send('focusin', '3d', { pointerType: undefined })
    send('focusout', '3d', { pointerType: undefined })
    wait(200)
    send('focusin', 'bom', { pointerType: undefined })
    wait(200)
    assert.deepEqual(views, ['bom'])
})

test('pages without tabs watch nothing', () => {
    assert.doesNotThrow(() => ViewTabIntent.bind(null, () => {}))
})
