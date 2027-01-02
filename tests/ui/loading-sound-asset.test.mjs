import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { SoundPlayer } from '../../src/ui/SoundPlayer.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/** Ignore mixer operations when examining the original PCM signal. */
function ignore() {}

/** Capture the file and loop interval that Web Audio receives for a spinner. */
async function loadingLoop() {
    const page = new FakePage()
    let loop
    page.defaultView = {
        /** Load the release asset selected by the player. */
        fetch(url) {
            const file = new URL('../../src' + url, import.meta.url)
            return new Response(readFileSync(file))
        },
        AudioContext: class {
            state = 'running'
            currentTime = 0
            /** Retain the PCM bytes for inspection. */
            decodeAudioData(bytes) {
                return Buffer.from(bytes)
            }
            /** Stand in for the mixer. */
            createGain() {
                return {
                    gain: { setValueAtTime: ignore, setTargetAtTime: ignore },
                    connect: ignore
                }
            }
            /** Record the region actually played, independent of other cues. */
            createBufferSource() {
                return {
                    /** Continue the Web Audio connection chain. */
                    connect(node) {
                        return node
                    },
                    /** Capture the loop alongside its starting offset. */
                    start(when, offset) {
                        if (this.loop) loop = { ...this, offset }
                    }
                }
            }
        }
    }
    const player = new SoundPlayer(page)
    player.configure({ enabled: true, effects: 35, ambient: false, level: 30 })
    player.activate()
    player.setLoading('preview', true)
    await settle()
    assert.ok(loop)
    assert.equal(loop.offset, loop.loopStart)
    return loop
}

test('the loading loop sustains soft, varied ticks across its seam', async () => {
    const { buffer, loopStart, loopEnd } = await loadingLoop()
    const rate = buffer.readUInt32LE(24)
    assert.equal(buffer.readUInt16LE(20), 1, 'PCM encoding')
    assert.equal(buffer.readUInt16LE(22), 1, 'mono')
    assert.equal(buffer.readUInt16LE(34), 16, '16-bit samples')
    const start = buffer.indexOf('data') + 8 + Math.round(loopStart * rate) * 2
    const frames = Math.round((loopEnd - loopStart) * rate)

    // Ignore faint echoes and group oscillations until 20 ms of quiet.
    const ticks = []
    let last = -rate
    for (let frame = 0; frame < frames; frame++) {
        const level = Math.abs(buffer.readInt16LE(start + frame * 2)) / 32768
        if (level < 0.02) continue
        if (frame - last > rate * 0.02) ticks.push({ frame, peak: 0 })
        const tick = ticks.at(-1)
        tick.peak = Math.max(tick.peak, level)
        last = frame
    }

    assert.ok(
        ticks.length >= 6 * (loopEnd - loopStart),
        'at least six ticks per second'
    )
    let previous = ticks.at(-1).frame - frames
    for (const tick of ticks) {
        assert.ok(tick.frame - previous < rate * 0.22, 'no gap over 220 ms')
        previous = tick.frame
    }
    const peaks = ticks.map((tick) => tick.peak)
    assert.ok(Math.max(...peaks) < 0.25, 'quiet peaks with headroom')
    assert.ok(
        Math.max(...peaks) > Math.min(...peaks) * 1.1,
        'vary tick strength'
    )
})
