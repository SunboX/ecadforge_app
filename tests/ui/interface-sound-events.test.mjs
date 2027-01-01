import assert from 'node:assert/strict'
import test from 'node:test'
import { AppState } from '../../src/core/AppState.mjs'
import { AppView } from '../../src/ui/AppView.mjs'
import { InterfaceSoundEvents } from '../../src/ui/InterfaceSoundEvents.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/**
 * Records the cues requested by the app without an audio device.
 * @param {string} [markup] Initial controls.
 * @param {object} [initial] Initial app state.
 * @returns {object} Test page with the event bindings used by the app.
 */
function setup(markup = '', initial = {}) {
    const page = new FakePage()
    page.body.innerHTML = markup
    const state = new AppState(initial)
    const calls = []
    const events = new InterfaceSoundEvents(page, state, {
        activate: () => calls.push('activate'),
        play: (cue) => calls.push(cue)
    })
    return {
        page,
        state,
        events,
        calls,
        /** Sends one user event to a control or its child. */
        fire(selector, type = 'click', options = {}) {
            page.querySelector(selector).dispatch(type, {
                isTrusted: true,
                ...options
            })
        }
    }
}

test('mouse, touch and keyboard can wake audio without sounding a press until activation', () => {
    const { fire, page, calls } = setup('<button>Open</button>')
    fire('button', 'pointerover')
    fire('button', 'focusin')
    fire('button', 'click', { isTrusted: false })
    fire('button', 'pointerdown', { button: 2 })
    fire('button', 'keydown', { key: 'Enter', repeat: true })
    assert.deepEqual(calls, [])

    fire('button', 'pointerdown', { pointerType: 'touch' })
    fire('button', 'pointercancel')
    fire('button', 'keydown', { key: 'Enter' })
    assert.deepEqual(calls, ['activate', 'activate'])

    page.body.innerHTML = '<button><svg><use/></svg></button>'
    fire('use', 'click', { detail: 0 })
    assert.deepEqual(calls.slice(2), ['activate', 'tap'])
})

test('view, sidebar and preview tabs get one transition only for a new selection', () => {
    const { fire, calls } = setup(`
        <a data-view="3d" aria-selected="false"><span>3D</span></a>
        <a data-view="pcb" aria-selected="true">PCB</a>
        <button role="tab" data-sidebar-tab="layers" aria-selected="false"></button>
        <button data-view-chip="bom" aria-pressed="false"></button>
        <button data-view-chip="pcb" aria-pressed="true"></button>
    `)
    fire('span')
    fire('[data-view="pcb"]')
    fire('[data-sidebar-tab]')
    fire('[data-view-chip="bom"]')
    fire('[data-view-chip="pcb"]')
    assert.deepEqual(
        calls.filter((cue) => cue !== 'activate'),
        ['view', 'view', 'view']
    )
})

test('a label and its input produce only one cue, switches follow their direction', () => {
    const { fire, calls, page } = setup(`
        <label data-local-open for="files">Open</label><input id="files" type="file">
        <label id="switch"><input type="checkbox" checked></label>
        <button aria-pressed="true"></button>
        <button aria-pressed="false"></button>
        <select></select>
    `)
    fire('[data-local-open]')
    fire('#files')
    fire('#files', 'change')
    fire('#switch')
    fire('[type="checkbox"]')
    fire('[type="checkbox"]', 'change')
    page.querySelector('[type="checkbox"]').checked = false
    fire('[type="checkbox"]', 'change')
    fire('[aria-pressed="true"]')
    fire('[aria-pressed="false"]')
    fire('select', 'change')
    assert.deepEqual(
        calls.filter((cue) => cue !== 'activate'),
        ['tap', 'on', 'off', 'off', 'on', 'tap']
    )
})

test('consent, disabled controls, sound settings, text editing and dragging stay quiet', () => {
    const { fire, calls } = setup(`
        <div data-analytics-consent><button><span>Choose</span></button></div>
        <button data-analytics-settings></button>
        <button disabled></button><button aria-disabled="true"></button>
        <div id="soundControl"><button></button><input type="checkbox"></div>
        <input type="range"><input type="text"><canvas></canvas>
    `)
    fire('span', 'pointerdown')
    fire('span')
    fire('[data-analytics-settings]')
    fire('[disabled]')
    fire('[aria-disabled]')
    assert.deepEqual(calls, [])
    fire('#soundControl button')
    fire('#soundControl input', 'change')
    assert.deepEqual(calls, ['activate'])
    fire('[type="text"]', 'change')
    fire('[type="range"]', 'input')
    fire('[type="range"]', 'change')
    fire('canvas', 'pointerdown')
    fire('canvas', 'pointermove')
    fire('canvas', 'pointerup')
    fire('canvas')
    assert.ok(calls.every((cue) => cue === 'activate'))
})

test('an early drawing and later project files share one opening cue', () => {
    const { state, calls } = setup()
    const first = { id: 'a', opening: 1, documentModel: {} }
    const second = { id: 'b', opening: 1, documentModel: {} }
    state.patch({ parseStatus: 'loading', statusMessage: 'Loading' })
    state.patch({ earlyDrawing: {}, activeView: 'pcb' })
    assert.deepEqual(calls, [])
    state.patch({
        earlyDrawing: null,
        documents: [first],
        parseStatus: 'ready',
        statusMessage: 'Opened'
    })
    state.patch({
        documents: [first, second],
        parseStatus: 'ready',
        statusMessage: 'Opened'
    })
    state.setValue('activeView', '3d')
    state.patch({ parseStatus: 'idle', statusMessage: 'Home', documents: [] })
    assert.deepEqual(calls, ['ready'])
})

test('errors sound on the landing page and on partial loads, never on a redraw', () => {
    const problem = { parseStatus: 'error', statusMessage: 'Failed' }
    const { state, calls } = setup('', problem)
    assert.deepEqual(calls, [])
    state.patch(problem)
    state.patch({ parseStatus: 'loading', statusMessage: 'Loading' })
    state.patch({ ...problem, documents: [{ id: 'a', documentModel: {} }] })
    state.setValue('activeSidebarTab', 'layers')
    state.setValue('locale', 'de')
    state.patch(problem)
    assert.deepEqual(calls, ['error', 'error', 'error'])
})

test('direct AppView messages distinguish notices and errors from progress or empty text', () => {
    const { events, calls, page } = setup('<span id="statusMessage"></span>')
    const view = new AppView(page, {
        onStatus: (notice) => events.notify(notice)
    })
    view.setStatus('In progress', 'loading')
    view.setStatus('  ')
    view.setStatus('', 'error')
    view.setStatus('Exported')
    view.setStatus('Failed', 'error')
    assert.deepEqual(calls, ['notice', 'error'])
    assert.equal(page.querySelector('#statusMessage').textContent, 'Failed')
})

test('selecting a sheet or the other board side differs from toggling a layer', () => {
    const { fire, calls } = setup(`
        <button class="document-rail__item" aria-pressed="true"></button>
        <button class="viewer-sidebar__row--button" data-document-id="a" aria-pressed="false"></button>
        <button data-pcb-view-side="bottom" aria-pressed="false"></button>
        <button data-pcb-layer-action="toggle" data-document-id="a" aria-pressed="true"></button>
    `)
    fire('.document-rail__item')
    fire('.viewer-sidebar__row--button')
    fire('[data-pcb-view-side]')
    fire('[data-pcb-layer-action]')
    assert.deepEqual(
        calls.filter((cue) => cue !== 'activate'),
        ['view', 'view', 'off']
    )
})
