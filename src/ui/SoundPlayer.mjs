/** Start and length in seconds within the single uncompressed effects file. */
const CUES = new Map([
    ['tap', [0, 0.08]],
    ['on', [0.08, 0.12]],
    ['off', [0.2, 0.12]],
    ['view', [0.32, 0.18]],
    ['ready', [0.5, 0.44]],
    ['notice', [0.94, 0.27]],
    ['error', [1.21, 0.35]],
    ['hover', [1.56, 0.05]],
    ['netHover', [3.53, 0.07]],
    ['netSelect', [3.6, 0.18]],
    ['componentHover', [3.78, 0.08]],
    ['componentSelect', [3.86, 0.21]]
])

const EFFECTS = '/audio/interface.wav'
const AMBIENCE = '/audio/orbit.mp3'

// The progress pulse loops between the UI and drawing cues. The ambience
// file duplicates a second at each edge to keep codec padding out of the loop.
const PULSE = { url: EFFECTS, start: 1.61, end: 3.53, attack: 0.003 }
const ADVANCE = { start: 4.07, length: 0.11 }
const BACKGROUND = { url: AMBIENCE, start: 1, end: 22, attack: 0.28 }

/** One Web Audio context for the page, created inside a user gesture. */
export class SoundPlayer {
    #window
    #context
    #activated = false
    #paused = false
    #resuming
    #settings
    #visible
    #buffers = new Map()
    #failed = new Set()
    #voices = new Set()
    #loops = new Map()
    /** @type {Map<string, number | undefined>} Active bars and indeterminate spinners. */
    #loading = new Map()
    #pending = null
    #lastCue = new Map()

    /** @param {Document} documentRef Viewer page. */
    constructor(documentRef) {
        this.#window = documentRef.defaultView
        this.#visible = !documentRef.hidden
        documentRef.addEventListener('visibilitychange', () =>
            this.#setVisible(!documentRef.hidden)
        )
        this.#window?.addEventListener?.('online', () => {
            if (this.#failed.size) this.configure(this.#settings)
        })
        this.#window?.addEventListener?.('pagehide', () =>
            this.#setVisible(false)
        )
        this.#window?.addEventListener?.('pageshow', () =>
            this.#setVisible(!documentRef.hidden)
        )
    }

    /** @param {boolean} visible Whether this page should be audible. */
    #setVisible(visible) {
        this.#visible = visible
        if (this.#settings) this.configure(this.#settings)
    }

    /** @returns {boolean} Master gate, including background tabs. */
    get #enabled() {
        return this.#visible && this.#settings?.enabled
    }

    /** @returns {number} Effective background gain. */
    get #level() {
        return this.#enabled && this.#settings.ambient
            ? this.#settings.level * 0.0025
            : 0
    }

    /** @returns {number} Effective effects gain. */
    get #effects() {
        return this.#enabled ? this.#settings.effects * 0.004 : 0
    }

    /**
     * Apply preference changes immediately, without starting audio on page load.
     * @param {{enabled: boolean, effects: number, ambient: boolean, level: number}} settings Mixer preferences.
     */
    configure(settings) {
        // Retry failed files only on a preference, visibility or connectivity
        // change. Repeated clicks while offline should not keep fetching.
        for (const url of this.#failed) this.#buffers.delete(url)
        this.#failed.clear()
        this.#settings = settings
        const context = this.#context
        if (!context) {
            // The very first gesture may have been the master switch on a
            // previously muted page. Its click precedes the new input value.
            if (this.#activated) this.activate()
            return
        }

        if (!this.#effects) {
            this.#pending = null
            this.#lastCue.clear()
            for (const voice of this.#voices) voice.stop()
            this.#voices.clear()
        }
        this.#syncLoops()
        if (!this.#level && !this.#effects) {
            this.#paused = true
            void context.suspend().catch(() => {})
            return
        }
        this.activate()
    }

    /**
     * Multiple indicators can represent a single job. Share one sound until
     * the last one finishes, regardless of progress reports or DOM moves.
     * @param {string} source Indicator identity.
     * @param {boolean} loading Whether this indicator is active.
     * @param {number} [fraction] Overall bar position, absent for spinners.
     */
    setLoading(source, loading, fraction) {
        const value = Number.isFinite(fraction)
            ? Math.min(1, Math.max(0, fraction))
            : undefined
        if (
            this.#loading.has(source) === loading &&
            this.#loading.get(source) === value
        )
            return
        if (loading) this.#loading.set(source, value)
        else this.#loading.delete(source)
        if (!this.#context) return
        this.#syncLoop(PULSE, this.#loading.size ? this.#effects : 0)
        const track = this.#loops.get(PULSE)
        if (track?.source) {
            try {
                this.#followBar(track)
            } catch {
                // A disconnected device must never interrupt the job.
            }
        }
    }

    /**
     * The newest measured bar sets the pitch and rhythm. A spinner never
     * overrides a bar. Add a short accent as each 5% boundary is crossed,
     * collapsing jumps into one sound instead of playing missed steps.
     * @param {{source: AudioBufferSourceNode, gain: GainNode, owner?: string, step?: number, lastTick?: number}} track Active scanner.
     */
    #followBar(track) {
        const bar = [...this.#loading].findLast(([, value]) =>
            Number.isFinite(value)
        )
        const [owner, fraction] = bar || []
        const now = this.#context.currentTime
        const rate = bar ? 0.73 + fraction * 0.79 : 0.92
        const pitch = track.source.playbackRate
        if (track.step === undefined) pitch.value = rate
        else pitch.setTargetAtTime(rate, now, 0.035)

        const step = bar ? Math.floor(fraction * 20) : 0
        const advanced =
            (!track.owner || owner === track.owner) && step > track.step
        track.owner = owner
        track.step = step
        if (!advanced || now - track.lastTick < 0.1) return
        track.lastTick = now
        // Share the scanner gain so ending or muting the job silences both.
        const tick = this.#context.createBufferSource()
        tick.buffer = track.source.buffer
        tick.playbackRate.value = rate
        tick.connect(track.gain)
        tick.start(0, ADVANCE.start, ADVANCE.length)
    }

    /** Unlock playback on real gestures. Audio support is optional for the viewer. */
    activate() {
        this.#activated = true
        if (!this.#effects && !this.#level) return
        try {
            if (!this.#context) {
                const Audio =
                    this.#window.AudioContext || this.#window.webkitAudioContext
                if (!Audio) return
                this.#context = new Audio()
                this.#syncLoops()
            }
            if (this.#paused || this.#context.state !== 'running') {
                this.#paused = false
                this.#resuming = this.#context.resume().catch(() => {})
            }
            if (this.#effects && !this.#buffers.has(EFFECTS))
                void this.#load(EFFECTS)
        } catch {
            // A restricted browser can deny audio even on a trusted gesture.
        }
    }

    /**
     * Share in-flight requests and decoded samples. A failed transfer must
     * never block a view switch or interrupt a project load.
     * @param {string} url Release-local audio file.
     * @returns {Promise<AudioBuffer | null>}
     */
    #load(url) {
        if (!this.#buffers.has(url)) this.#buffers.set(url, this.#decode(url))
        return this.#buffers.get(url)
    }

    /**
     * @param {string} url Audio file.
     * @returns {Promise<AudioBuffer | null>}
     */
    async #decode(url) {
        try {
            const response = await this.#window.fetch(url)
            if (response.ok)
                return await this.#context.decodeAudioData(
                    await response.arrayBuffer()
                )
        } catch {
            // The page can still work offline or without this decoder.
        }
        this.#failed.add(url)
        return null
    }

    /**
     * Play only the latest pending interaction. Never replay a queue of clicks
     * when the network or audio device finally becomes available.
     * @param {string} name Cue name.
     * @returns {Promise<void>}
     */
    async play(name) {
        const context = this.#context
        const cue = CUES.get(name)
        if (!context || !cue || !this.#effects) return
        // A passing pointer must not replace a click or message still decoding.
        const hover = ['hover', 'netHover', 'componentHover'].includes(name)
        if (hover && this.#pending) return
        const time = performance.now()
        // Keep one rate limit across targets when crossing a dense board.
        const group = hover ? 'hover' : name
        const previous = this.#lastCue.get(group)
        const cooldown = hover
            ? 85
            : ['ready', 'notice', 'error'].includes(name)
              ? 240
              : 55
        if (previous !== undefined && time - previous < cooldown) return
        this.#lastCue.set(group, time)
        const request = {}
        this.#pending = request
        const buffer = await this.#load(EFFECTS)
        // Firefox can finish decoding the first cue before the audio device
        // is ready. Keep the same freshness and mute checks after resuming.
        if (context.state !== 'running') await this.#resuming
        if (this.#pending !== request) return
        this.#pending = null
        if (
            !buffer ||
            context.state !== 'running' ||
            !this.#effects ||
            performance.now() - time > 300
        )
            return
        try {
            const source = context.createBufferSource()
            const gain = context.createGain()
            gain.gain.value = this.#effects
            source.buffer = buffer
            source.connect(gain).connect(context.destination)
            source.onended = () => this.#voices.delete(source)
            source.start(0, ...cue)
            this.#voices.add(source)
        } catch {
            // Device interruption must leave the visual notification intact.
        }
    }

    /** Apply both mixer channels when activating, hiding or changing settings. */
    #syncLoops() {
        this.#syncLoop(BACKGROUND, this.#level)
        this.#syncLoop(PULSE, this.#loading.size ? this.#effects : 0)
    }

    /**
     * @param {typeof PULSE} clip Loop segment and fade time.
     * @param {number} level Current gain, or zero to cancel playback.
     */
    #syncLoop(clip, level) {
        const track = this.#loops.get(clip)
        if (!track) {
            if (level && !this.#failed.has(clip.url))
                void this.#startLoop(clip, level)
            return
        }
        if (track.level === level) return
        track.level = level
        if (!level) this.#loops.delete(clip)
        if (!track.source) return
        const now = this.#context.currentTime
        if (level) track.gain.gain.setTargetAtTime(level, now, 0.035)
        else if (!this.#effects) track.source.stop()
        else {
            track.gain.gain.setTargetAtTime(0, now, 0.012)
            track.source.stop(now + 0.08)
        }
    }

    /**
     * @param {typeof PULSE} clip A loop within a release-local file.
     * @param {number} level Initial gain. May change during decoding.
     */
    async #startLoop(clip, level) {
        const track = { level, lastTick: -Infinity }
        this.#loops.set(clip, track)
        const buffer = await this.#load(clip.url)
        if (this.#loops.get(clip) !== track) return
        if (!buffer) {
            this.#loops.delete(clip)
            return
        }
        try {
            const context = this.#context
            const source = context.createBufferSource()
            const gain = context.createGain()
            gain.gain.setValueAtTime(0, context.currentTime)
            gain.gain.setTargetAtTime(
                track.level,
                context.currentTime,
                clip.attack
            )
            source.buffer = buffer
            source.loop = true
            source.loopStart = clip.start
            source.loopEnd = clip.end
            source.connect(gain).connect(context.destination)
            track.source = source
            track.gain = gain
            if (clip === PULSE) this.#followBar(track)
            source.start(0, clip.start)
        } catch {
            // A device without loop support can still play individual effects.
            this.#loops.delete(clip)
        }
    }
}
