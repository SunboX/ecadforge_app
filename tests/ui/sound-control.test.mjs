import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { SoundControl } from '../../src/ui/SoundControl.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const html = await readFile(
    new URL('../../src/index.html', import.meta.url),
    'utf8'
)
const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/u)[0]

/** Mount the real toolbar and record the preferences received by the player. */
function setup(storage = new Map()) {
    const page = new FakePage()
    page.body.innerHTML = header
    page.defaultView = new EventTarget()
    const mixer = []
    const played = []
    const player = {
        configure: (settings) => mixer.push(settings),
        play: (cue) => played.push(cue)
    }
    const browserStorage = {
        getItem: (key) => storage.get(key),
        setItem: (key, value) => storage.set(key, value)
    }
    new SoundControl(page, { storage: browserStorage, player })
    return {
        mixer,
        played,
        page,
        browserStorage,
        node: (id) => page.querySelector('#' + id),
        /** Simulate a user committing the new switch or slider position. */
        set(id, value) {
            const node = this.node(id)
            if (typeof value === 'boolean') node.checked = value
            else node.value = String(value)
            node.dispatch('input')
            node.dispatch('change')
        }
    }
}

test('mixer opens from the header and closes on Escape or when moving outside', () => {
    const { node, page, played } = setup()
    const button = node('soundButton')
    const panel = node('soundPanel')
    assert.ok(panel.hidden)
    button.click()
    assert.equal(page.activeElement, button)
    assert.deepEqual(played, ['tap'])
    assert.equal(button.getAttribute('aria-expanded'), 'true')
    node('soundEnabled').dispatch('focusin')
    assert.equal(panel.hidden, false)
    node('soundEffects').dispatch('keydown', { key: 'Escape' })
    assert.equal(button.getAttribute('aria-expanded'), 'false')
    assert.equal(page.activeElement, button)
    for (const type of ['focusin', 'pointerdown']) {
        button.click()
        node('themeToggle').dispatch(type)
        assert.ok(panel.hidden)
    }
})

test('global mute remembers both levels and the ambience choice across reloads', () => {
    const storage = new Map()
    const ui = setup(storage)
    assert.deepEqual(ui.mixer, [
        { enabled: true, effects: 35, ambient: false, level: 30 }
    ])
    assert.equal(storage.size, 0)
    assert.ok(ui.node('soundAmbienceLevel').disabled)
    ui.node('soundPreview').click()
    assert.deepEqual(ui.played, ['ready'])
    ui.set('soundAmbient', true)
    ui.set('soundAmbienceLevel', 42)
    ui.set('soundEffects', 16)
    ui.set('soundEnabled', false)
    assert.deepEqual(ui.played, ['ready', 'on', 'on'])
    const restored = setup(storage)
    for (const control of [
        'soundEffects',
        'soundAmbient',
        'soundAmbienceLevel',
        'soundPreview'
    ])
        assert.ok(restored.node(control).disabled)
    assert.ok(restored.node('soundControl').classList.contains('is-muted'))
    restored.set('soundEnabled', true)
    assert.deepEqual(restored.mixer.at(-1), {
        enabled: true,
        effects: 16,
        ambient: true,
        level: 42
    })
    restored.set('soundEffects', 0)
    assert.ok(restored.node('soundPreview').disabled)
    assert.equal(
        restored.node('soundControl').classList.contains('is-muted'),
        false
    )
    restored.set('soundAmbient', false)
    assert.ok(restored.node('soundControl').classList.contains('is-muted'))
})

test('a different tab can mute playback, invalid levels fall back and denied storage leaves controls usable', () => {
    const storage = new Map()
    const ui = setup(storage)
    storage.set(
        'ecadforge.sound',
        JSON.stringify({
            enabled: false,
            effects: -1,
            ambient: 'false',
            level: 200
        })
    )
    ui.page.defaultView.dispatchEvent(
        Object.assign(new Event('storage'), {
            storageArea: ui.browserStorage,
            key: 'ecadforge.sound'
        })
    )
    assert.deepEqual(ui.mixer.at(-1), {
        enabled: false,
        effects: 35,
        ambient: false,
        level: 30
    })
    assert.deepEqual(ui.played, [])
    const deny = () => {
        throw new Error('Storage disabled')
    }
    const local = setup({ get: deny, set: deny })
    local.set('soundEnabled', false)
    assert.equal(local.mixer.at(-1).enabled, false)
})

test('the ambience switch confirms its direction and respects the effects level', () => {
    const ui = setup()
    ui.set('soundAmbient', true)
    ui.set('soundAmbient', false)
    ui.set('soundEffects', 0)
    ui.set('soundAmbient', true)
    assert.deepEqual(ui.played, ['on', 'off'])
})
