import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { SoundPlayer } from '../../src/ui/SoundPlayer.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const defaults = { enabled: true, effects: 35, ambient: false, level: 30 }

/** Observe source starts, stops and gains at the browser audio boundary. */
function setup(
    settings = defaults,
    fetchFile = async () => ({ ok: true, arrayBuffer: async () => ({}) })
) {
    const page = new FakePage()
    const requests = []
    const sources = []
    const contexts = []
    page.defaultView = Object.assign(new EventTarget(), {
        fetch: async (url) => {
            requests.push(url)
            return fetchFile(url)
        },
        AudioContext: class {
            currentTime = 10
            state = 'running'
            /** Register each device allocation. */
            constructor() {
                contexts.push(this)
            }
            /** Stand in for a browser decoder. */
            async decodeAudioData(bytes) {
                return bytes
            }
            /** Release the audio device. */
            async suspend() {
                this.state = 'suspended'
            }
            /** Resume the same context. */
            async resume() {
                this.state = 'running'
            }
            /** Capture the requested target gain. */
            createGain() {
                return {
                    gain: {
                        value: 1,
                        /** Record the initial level of a fade. */
                        setValueAtTime(value) {
                            this.value = value
                        },
                        /** Record the envelope target. */
                        setTargetAtTime(value) {
                            this.value = value
                        }
                    },
                    /** Accept a destination. */
                    connect() {}
                }
            }
            /** Capture each sound actually started. */
            createBufferSource() {
                return {
                    playbackRate: {
                        value: 1,
                        /** Record the latest pitch of a running progress signal. */
                        setTargetAtTime(rate) {
                            this.value = rate
                        }
                    },
                    /** Record the channel's gain. */
                    connect(node) {
                        this.gain = node.gain
                        return node
                    },
                    /** Record the region of the buffer being played. */
                    start(when, offset, duration) {
                        sources.push(this)
                        this.offset = offset
                        this.duration = duration
                    },
                    /** Record termination including scheduled fades. */
                    stop(when = 0) {
                        this.stopTime = when
                    }
                }
            }
        }
    })
    const player = new SoundPlayer(page)
    player.configure(settings)
    return { player, requests, sources, contexts, page }
}

test('one effects file serves interface controls and messages and rapid repeats stay quiet', async () => {
    const { player, requests, sources, contexts } = setup()
    await player.play('notice')
    assert.equal(contexts.length, 0)
    assert.deepEqual(requests, [])
    player.activate()
    player.activate()
    for (const name of [
        'tap',
        'tap',
        'hover',
        'hover',
        'on',
        'off',
        'view',
        'ready',
        'notice',
        'error',
        'error'
    ])
        await player.play(name)
    assert.equal(contexts.length, 1)
    assert.deepEqual(requests, ['/audio/interface.wav'])
    assert.equal(sources.length, 8)
    assert.equal(new Set(sources.map((node) => node.offset)).size, 8)
    assert.ok(
        sources.every((node) => node.gain.value > 0 && node.gain.value < 1)
    )
})

test('muted first interaction allocates nothing until unmuting and resumes only enabled channels', async () => {
    const settings = { ...defaults, ambient: true }
    const { player, requests, sources, contexts } = setup({
        ...settings,
        enabled: false
    })
    player.activate()
    assert.deepEqual(requests, [])
    assert.equal(contexts.length, 0)
    player.configure(settings)
    await player.play('on')
    await settle()
    assert.equal(sources.length, 2)
    const loop = sources.find((node) => node.loop)
    const gain = loop.gain.value
    player.configure({ ...settings, effects: 0, level: 50 })
    await player.play('notice')
    assert.equal(sources.length, 2)
    assert.ok(loop.gain.value > gain)
    assert.equal(loop.stopTime, undefined)
    player.configure({ ...settings, enabled: false })
    assert.ok(sources.every((node) => node.stopTime === 0))
    assert.equal(contexts[0].state, 'suspended')
    player.configure(defaults)
    await player.play('tap')
    assert.equal(contexts[0].state, 'running')
    assert.equal(sources.length, 3)
    assert.equal(requests.length, 2)
})

test('a hidden page cancels pending effects and resumes a single ambient loop on return', async () => {
    const { player, page, contexts, sources } = setup({
        ...defaults,
        ambient: true
    })
    player.activate()
    const click = player.play('view')
    page.hidden = true
    page.notify({ type: 'visibilitychange' })
    await click
    await settle()
    assert.equal(contexts[0].state, 'suspended')
    assert.deepEqual(sources, [])
    page.hidden = false
    page.notify({ type: 'visibilitychange' })
    player.activate()
    await settle()
    assert.equal(sources.length, 1)
    assert.equal(sources[0].loop, true)
    assert.ok(sources[0].loopEnd > sources[0].loopStart)
    player.configure(defaults)
    assert.equal(sources[0].gain.value, 0)
    assert.ok(sources[0].stopTime > contexts[0].currentTime)
    await player.play('tap')
    assert.equal(sources.length, 2)
})

test('level zero permits ambience alone and a late download cannot undo mute', async () => {
    const settings = { ...defaults, ambient: true, effects: 0 }
    const { player, requests, sources } = setup(settings)
    player.activate()
    await player.play('ready')
    player.configure({ ...settings, enabled: false })
    await settle()
    assert.deepEqual(requests, ['/audio/orbit.mp3'])
    assert.deepEqual(sources, [])
})

test('offline sound files recover without reopening the document or fetching on every click', async () => {
    let offline = true
    const { player, requests, sources, page } = setup(
        { ...defaults, ambient: true },
        async () => {
            if (offline) throw new Error('Disconnected')
            return { ok: true, arrayBuffer: async () => ({}) }
        }
    )
    player.activate()
    await player.play('tap')
    player.activate()
    await player.play('view')
    assert.equal(requests.length, 2)
    assert.deepEqual(sources, [])
    offline = false
    page.defaultView.dispatchEvent(new Event('online'))
    await player.play('ready')
    await settle()
    assert.equal(requests.length, 4)
    assert.equal(sources.length, 2)
})

test('missing or restricted Web Audio leaves the rest of the app operational', async () => {
    const { player, page, requests } = setup()
    delete page.defaultView.AudioContext
    player.activate()
    await player.play('error')
    page.defaultView.AudioContext = class {
        /** Simulate an unavailable device. */
        constructor() {
            throw new Error('Unavailable')
        }
    }
    player.activate()
    await player.play('ready')
    assert.deepEqual(requests, [])
})

test('the first cue waits for a slow audio device and still respects mute', async () => {
    for (const muted of [false, true]) {
        const { player, page, sources } = setup()
        let resume
        const ready = new Promise((resolve) => {
            resume = resolve
        })
        page.defaultView.AudioContext = class extends (
            page.defaultView.AudioContext
        ) {
            state = 'suspended'
            /** Complete the resume only after the sound file has arrived. */
            async resume() {
                await ready
                this.state = 'running'
            }
        }
        player.activate()
        const cue = player.play('view')
        await settle()
        assert.deepEqual(sources, [])
        if (muted) player.configure({ ...defaults, enabled: false })
        resume()
        await cue
        assert.equal(sources.length, muted ? 0 : 1)
    }
})

test('hover never replaces a pending notification or queues a burst of pointer entries', async () => {
    const { player, sources } = setup()
    player.activate()
    await Promise.all([player.play('error'), player.play('hover')])
    assert.equal(sources.length, 1)
    assert.equal(sources[0].offset, 1.21)
    await player.play('hover')
    await player.play('hover')
    assert.equal(sources.length, 2)
    assert.equal(sources[1].duration, 0.05)
})

test('overlapping spinners share one pulse on the effects channel until the last job finishes', async () => {
    const { player, requests, sources, contexts } = setup()
    player.setLoading('preview', true)
    assert.deepEqual(requests, [])
    player.activate()
    player.setLoading('activity', true)
    player.setLoading('activity', true)
    await settle()
    await player.play('hover')
    assert.deepEqual(requests, ['/audio/interface.wav'])
    assert.equal(sources.length, 2)
    const [pulse, hover] = sources
    assert.ok(pulse.loop && !hover.loop)
    assert.equal(pulse.offset, pulse.loopStart)
    assert.ok(pulse.loopStart >= hover.offset + hover.duration)
    assert.ok(pulse.loopEnd - pulse.loopStart > 1)
    player.setLoading('preview', false)
    player.configure({ ...defaults, effects: 17 })
    assert.ok(pulse.gain.value < hover.gain.value)
    assert.equal(pulse.stopTime, undefined)
    player.setLoading('activity', false)
    assert.equal(pulse.gain.value, 0)
    assert.ok(pulse.stopTime < contexts[0].currentTime + 0.1)
})

test('hiding, disabling effects or muting stops the pulse without losing the job', async () => {
    const settings = { ...defaults, ambient: true }
    const { player, page, sources } = setup(settings)
    player.activate()
    player.setLoading('export', true)
    await settle()
    const [background, pulse] = sources
    assert.equal(sources.length, 2)
    player.configure({ ...settings, effects: 0 })
    assert.equal(pulse.stopTime, 0)
    assert.equal(background.stopTime, undefined)
    player.configure(settings)
    await settle()
    assert.equal(sources.length, 3)
    page.hidden = true
    page.notify({ type: 'visibilitychange' })
    assert.ok(sources.every((node) => node.stopTime === 0))
    page.hidden = false
    page.notify({ type: 'visibilitychange' })
    await settle()
    assert.equal(sources.length, 5)
    player.configure({ ...settings, enabled: false })
    assert.ok(sources.every((node) => node.stopTime === 0))
    player.setLoading('export', false)
    player.configure(defaults)
    await settle()
    assert.equal(sources.length, 5)
})

test('a late effects download cannot start a pulse after the spinner has closed', async () => {
    const { player, sources } = setup()
    player.activate()
    player.setLoading('activity', true)
    player.setLoading('activity', false)
    await settle()
    assert.deepEqual(sources, [])
})

test('nets and components have distinct hover and selection sounds in the same file', async () => {
    const { player, requests, sources } = setup()
    player.activate()
    await player.play('netHover')
    await player.play('componentHover')
    await player.play('hover')
    assert.equal(sources.length, 1)
    await player.play('netSelect')
    await player.play('componentSelect')
    assert.equal(sources.length, 3)
    assert.deepEqual(requests, ['/audio/interface.wav'])

    const other = setup()
    other.player.activate()
    await other.player.play('componentHover')
    await other.player.play('componentSelect')
    assert.equal(other.sources.length, 2)
    const [netHover, netSelect, componentSelect] = sources
    const [componentHover] = other.sources
    const offsets = [netHover, netSelect, componentHover, componentSelect].map(
        (node) => node.offset
    )
    assert.equal(new Set(offsets).size, 4)
    assert.ok(netSelect.duration > netHover.duration)
    assert.ok(componentSelect.duration > componentHover.duration)
})

test('progress steps use short fixed-speed clicks with a quiet interval between them', async () => {
    const { player, sources, contexts } = setup()
    player.activate()
    player.setLoading('activity', true, 0)
    await settle()
    const [scanner] = sources
    player.setLoading('activity', true, 0.03)
    assert.equal(scanner.playbackRate.value, 1)
    assert.equal(sources.length, 1)
    player.setLoading('activity', true, 0.05)
    assert.equal(sources.length, 2)
    const first = sources[1]
    assert.equal(first.playbackRate.value, scanner.playbackRate.value)
    assert.equal(first.gain, scanner.gain)
    player.setLoading('activity', true, 0.25)
    assert.equal(sources.length, 2)
    contexts[0].currentTime += 0.25
    player.setLoading('activity', true, 0.4)
    assert.equal(sources.length, 2)
    contexts[0].currentTime += 0.1
    player.setLoading('activity', true, 0.4)
    assert.equal(sources.length, 2)
    player.setLoading('activity', true, 0.94)
    assert.equal(sources.length, 3)
    assert.equal(sources[2].playbackRate.value, 1)
    assert.equal(sources[2].offset, first.offset)
    assert.equal(scanner.playbackRate.value, 1)
    assert.equal(sources.filter((node) => node.loop).length, 1)
    player.setLoading('activity', false)
    assert.equal(first.gain.value, 0)
})

test('a spinner shares the loading channel and muted progress clicks are never replayed', async () => {
    const { player, sources } = setup()
    player.activate()
    player.setLoading('export', true, 0.6)
    await settle()
    const value = sources[0].playbackRate.value
    player.setLoading('preview', true)
    assert.equal(sources[0].playbackRate.value, value)
    player.configure({ ...defaults, enabled: false })
    player.setLoading('export', true, 0.8)
    player.configure(defaults)
    await settle()
    assert.equal(sources.length, 2)
    assert.equal(sources[1].playbackRate.value, value)
    player.setLoading('export', false)
    assert.equal(sources.length, 2)
    assert.equal(sources[1].playbackRate.value, value)
    player.setLoading('preview', false)
    assert.equal(sources[1].gain.value, 0)
})
