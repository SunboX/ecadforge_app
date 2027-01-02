import assert from 'node:assert/strict'
import test from 'node:test'
import { AppState } from '../../src/core/AppState.mjs'
import { ExternalWorksheet } from '../../src/core/ExternalWorksheet.mjs'
import { AppView } from '../../src/ui/AppView.mjs'
import { InterfaceSoundEvents } from '../../src/ui/InterfaceSoundEvents.mjs'
import { SchematicComponentSelectionBinder } from '../../src/ui/SchematicComponentSelectionBinder.mjs'
import { FakePage } from '../helpers/FakePage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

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
    const loading = new Map()
    const events = new InterfaceSoundEvents(page, state, {
        activate: () => calls.push('activate'),
        play: (cue) => calls.push(cue),
        setLoading: (source, active) => loading.set(source, active)
    })
    return {
        page,
        state,
        events,
        calls,
        loading,
        /** Sends one user event to a control or its child. */
        fire(selector, type = 'click', options = {}) {
            page.querySelector(selector).dispatch(type, {
                isTrusted: true,
                ...options
            })
        },
        /** Moves the mouse onto a target, optionally from another element. */
        hover(selector, from = null) {
            this.fire(selector, 'pointerover', {
                pointerType: 'mouse',
                relatedTarget: from && page.querySelector(from)
            })
            this.fire(selector, 'pointermove', { pointerType: 'mouse' })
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

test('mouse entry sounds once across children of each control without waking audio', () => {
    const ui = setup(`
        <button><svg><use/></svg><span>Open</span></button>
        <a href="/"><strong>Home</strong></a>
        <details><summary>More</summary></details>
    `)
    ui.hover('use')
    ui.hover('span', 'use')
    ui.hover('button', 'span')
    assert.deepEqual(ui.calls, ['hover'])
    ui.hover('strong', 'button')
    ui.hover('summary', 'strong')
    ui.page.body.innerHTML = '<div role="tab"></div>'
    ui.hover('[role="tab"]')
    assert.deepEqual(ui.calls, ['hover', 'hover', 'hover', 'hover'])
})

test('redrawing controls under a stationary mouse cannot play a hover sound', () => {
    const ui = setup(
        '<button>Apply</button><button id="cancel">Cancel</button>'
    )
    ui.fire('button', 'pointerover', { pointerType: 'mouse' })
    assert.deepEqual(ui.calls, [])
    ui.hover('#cancel', 'button')
    ui.fire('#cancel', 'pointermove', { pointerType: 'mouse' })
    assert.deepEqual(ui.calls, ['hover'])
})

test('labels share their control’s hover cue and respect its disabled state', () => {
    const ui = setup(`
        <label id="switch"><span>Toggle</span><input type="checkbox"></label>
        <label data-local-open for="files">Open</label><input id="files" type="file">
        <select></select><input type="range">
    `)
    // Supply the native HTMLLabelElement associations for this test page.
    const checkbox = ui.page.querySelector('[type="checkbox"]')
    ui.page.querySelector('#switch').control = checkbox
    ui.page.querySelector('[data-local-open]').control =
        ui.page.querySelector('#files')
    ui.hover('span')
    ui.hover('[type="checkbox"]', 'span')
    ui.hover('#switch', '[type="checkbox"]')
    assert.deepEqual(ui.calls, ['hover'])
    checkbox.setAttribute('disabled', '')
    ui.hover('span')
    ui.hover('[type="checkbox"]')
    assert.deepEqual(ui.calls, ['hover'])
    ui.hover('[data-local-open]')
    ui.hover('#files', '[data-local-open]')
    ui.hover('select', '#files')
    ui.hover('[type="range"]', 'select')
    assert.deepEqual(ui.calls, ['hover', 'hover', 'hover', 'hover'])
})

test('schematic symbols, sheets and nets sound on entry across their hit and highlight shapes', () => {
    const ui = setup(`
        <svg>
            <g data-schematic-component-key="a"><rect/></g>
            <circle data-schematic-component-key="a"/>
            <g data-schematic-component-key="b" data-schematic-sheet-file="child"><text/></g>
            <g data-schematic-net-name="b"><path/><line/></g>
            <polyline data-schematic-net-name="c"/>
        </svg>
    `)
    ui.hover('rect')
    ui.hover('circle', 'rect')
    ui.hover('text', 'circle')
    ui.hover('path', 'text')
    ui.hover('line', 'path')
    ui.hover('polyline', 'line')
    ui.hover('svg', 'polyline')
    assert.deepEqual(ui.calls, [
        'componentHover',
        'hover',
        'netHover',
        'netHover'
    ])
})

test('only accepted schematic picks sound, with one cue per click or touch tap', () => {
    const ui = setup(`
        <svg>
            <g data-schematic-component-key="a"><rect/></g>
            <g data-schematic-component-key="b" data-schematic-sheet-file="child"><text/></g>
            <g data-schematic-net-name="a"><path/></g>
        </svg>
    `)
    const svg = ui.page.querySelector('svg')
    // Forward native CustomEvents through the fake page’s bubbling dispatcher.
    for (const shape of svg.querySelectorAll('rect, text, path')) {
        shape.dispatchEvent = (event) =>
            shape.dispatch(event.type, { detail: event.detail })
    }
    const dispose = SchematicComponentSelectionBinder.bind(
        svg,
        'a',
        () => {},
        () => {},
        () => {}
    )
    ui.fire('rect', 'mousedown', { button: 0, clientX: 2 })
    ui.fire('rect', 'click', { clientX: 36 })
    ui.fire('path', 'mousedown', { button: 0 })
    svg.setAttribute('viewBox', '0 0 30 30')
    ui.fire('path')
    ui.fire('svg')
    ui.fire('rect', 'click', { isTrusted: false })
    assert.ok(ui.calls.every((cue) => cue === 'activate'))
    ui.fire('rect')
    ui.fire('path')
    ui.fire('text')
    ui.fire('path', 'touchstart', { touches: [{ clientX: 10 }] })
    ui.fire('path', 'touchend', { changedTouches: [{ clientX: 12 }] })
    ui.fire('path', 'click', { pointerType: 'touch' })
    ui.fire('path', 'touchstart', { touches: [{ clientX: 10 }] })
    ui.fire('path', 'touchend', { changedTouches: [{ clientX: 44 }] })
    dispose()
    ui.fire('rect')
    assert.deepEqual(
        ui.calls.filter((cue) => cue !== 'activate'),
        ['componentSelect', 'netSelect', 'view', 'netSelect']
    )
})

test('board picks distinguish hover from selection and leave blank space quiet', () => {
    const ui = setup('<canvas></canvas>')
    ui.hover('canvas')
    assert.deepEqual(ui.calls, [])
    for (const detail of ['component', 'net']) {
        ui.fire('canvas', 'pcb-object-hover', { isTrusted: false, detail })
        ui.fire('canvas', 'pcb-object-select', { isTrusted: false, detail })
    }
    assert.deepEqual(ui.calls, [
        'componentHover',
        'componentSelect',
        'netHover',
        'netSelect'
    ])
})

test('sidebar picks distinguish component and net rows from copy and export actions', () => {
    const ui = setup(`
        <button data-pcb-component-key="a" aria-pressed="false"><span>A</span><strong>Part</strong></button>
        <button data-pcb-net-key="a" aria-pressed="true"><em>Net</em></button>
        <button data-pcb-component-key="a" data-selected-part-export-format="step"></button>
        <button data-component-detail-copy></button>
    `)
    ui.hover('span')
    ui.hover('strong', 'span')
    ui.fire('strong')
    ui.hover('em', 'strong')
    ui.fire('em')
    ui.hover('[data-selected-part-export-format]', 'em')
    ui.fire('[data-selected-part-export-format]')
    ui.hover(
        '[data-component-detail-copy]',
        '[data-selected-part-export-format]'
    )
    ui.fire('[data-component-detail-copy]')
    assert.deepEqual(
        ui.calls.filter((cue) => cue !== 'activate'),
        [
            'componentHover',
            'componentSelect',
            'netHover',
            'netSelect',
            'hover',
            'tap',
            'hover',
            'tap'
        ]
    )
})

test('links, disclosure controls, fields, splitters and sorting activate once each', () => {
    const ui = setup(`
        <a href="/"><span>Home</span></a>
        <details><summary>More</summary></details>
        <input type="search" data-bom-filter><input type="url"><input type="text">
        <div role="separator" tabindex="0"></div>
        <table><thead><tr><th><button data-bom-sort="value">Value</button></th></tr></thead>
            <tbody><tr data-bom-search="a"><td>Part</td></tr></tbody></table>
        <button role="switch" aria-checked="false"></button>
        <input type="range"><input type="color">
    `)
    for (const selector of [
        'span',
        'summary',
        '[type="search"]',
        '[type="url"]',
        '[type="text"]',
        '[role="separator"]',
        '[data-bom-sort]'
    ]) {
        ui.hover(selector)
        ui.fire(selector)
        assert.deepEqual(ui.calls.splice(0), ['hover', 'activate', 'tap'])
    }
    ui.hover('td')
    ui.fire('td')
    ui.hover('[role="switch"]')
    ui.fire('[role="switch"]')
    ui.fire('[type="search"]', 'input')
    ui.fire('[type="text"]', 'change')
    ui.fire('[type="range"]', 'input')
    ui.fire('[type="range"]', 'change')
    ui.fire('[type="color"]', 'change')
    assert.deepEqual(
        ui.calls.filter((cue) => cue !== 'activate'),
        ['hover', 'on', 'tap', 'tap']
    )
})

test('hover ignores touch, pen, drags, synthetic events and inactive or private controls', () => {
    const ui = setup(`
        <button>Open</button>
        <button disabled><span>Unavailable</span></button>
        <div aria-disabled="true"><a href="/">Home</a></div>
        <div inert><select></select></div>
        <div data-analytics-consent><button><strong>Choose</strong></button></div>
        <button data-analytics-settings></button>
        <input type="hidden"><canvas></canvas>
    `)
    ui.fire('button', 'pointerover', { pointerType: 'touch' })
    ui.fire('button', 'pointerover', { pointerType: 'pen' })
    ui.fire('button', 'pointerover', { pointerType: 'mouse', buttons: 1 })
    ui.fire('button', 'pointerover', { pointerType: 'mouse', isTrusted: false })
    ui.hover('span')
    ui.hover('a')
    ui.hover('select')
    ui.hover('strong')
    ui.hover('[data-analytics-settings]')
    ui.hover('input')
    ui.hover('canvas')
    assert.deepEqual(ui.calls, [])
})

test('view, sidebar and preview tabs get one transition only for a new selection', () => {
    const { fire, calls } = setup(`
        <a data-view="3d" aria-selected="false"><span>3D</span></a>
        <a data-view="pcb" aria-selected="true">PCB</a>
        <button role="tab" data-sidebar-tab="layers" aria-selected="false"></button>
        <button data-view-chip="bom" aria-pressed="false"></button>
        <button data-view-chip="pcb" aria-pressed="true"></button>
        <button data-scene-3d-preset="top" aria-pressed="false"></button>
    `)
    fire('span')
    fire('[data-view="pcb"]')
    fire('[data-sidebar-tab]')
    fire('[data-view-chip="bom"]')
    fire('[data-view-chip="pcb"]')
    fire('[data-scene-3d-preset]')
    assert.deepEqual(
        calls.filter((cue) => cue !== 'activate'),
        ['view', 'view', 'view', 'view']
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
    assert.deepEqual(calls, ['activate', 'activate', 'activate'])
    fire('[disabled]')
    fire('[aria-disabled]')
    assert.equal(calls.length, 3)
    fire('#soundControl button')
    fire('#soundControl input', 'change')
    assert.equal(calls.length, 4)
    fire('[type="text"]', 'change')
    fire('[type="range"]', 'input')
    fire('canvas', 'pointerdown')
    fire('canvas', 'pointermove')
    fire('canvas', 'pointerup')
    fire('canvas')
    assert.ok(calls.every((cue) => cue === 'activate'))
})

test('worksheet loading follows the active sheet without a status message', async () => {
    const documents = await FakeViewerPage.open({
        'a.kicad_sch': FakeViewerPage.SHEET,
        'b.kicad_sch': FakeViewerPage.SHEET
    })
    const { state, loading, calls } = setup('', {
        documents,
        activeDocumentId: documents[0].id
    })
    const scope = ExternalWorksheet.scope(documents[0])
    assert.equal(loading.get('worksheet'), false)
    state.setExternalWorksheet(scope, { loading: true })
    assert.equal(loading.get('worksheet'), true)
    state.setValue('activeDocumentId', documents[1].id)
    assert.equal(loading.get('worksheet'), false)
    state.setValue('activeDocumentId', documents[0].id)
    assert.equal(loading.get('worksheet'), true)
    state.setExternalWorksheet(scope, { worksheet: {} })
    assert.equal(loading.get('worksheet'), false)
    assert.deepEqual(calls, [])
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
