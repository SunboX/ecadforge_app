/** Start and length in seconds within the single uncompressed effects file. */
const CUES = new Map([
    ['tap', [0, 0.08]],
    ['on', [0.08, 0.12]],
    ['off', [0.2, 0.12]],
    ['view', [0.32, 0.18]],
    ['ready', [0.5, 0.44]],
    ['notice', [0.94, 0.27]],
    ['error', [1.21, 0.35]]
])

const EFFECTS = '/audio/interface.wav'
const AMBIENCE = '/audio/orbit.mp3'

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
    #ambience = null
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
        if (!this.#level && this.#ambience) {
            const { source, gain } = this.#ambience
            this.#ambience = null
            if (source && !this.#effects) source.stop()
            else if (source) {
                gain.gain.setTargetAtTime(0, context.currentTime, 0.012)
                source.stop(context.currentTime + 0.08)
            }
        }
        if (!this.#level && !this.#effects) {
            this.#paused = true
            void context.suspend().catch(() => {})
            return
        }
        this.activate()
        if (this.#ambience?.gain)
            this.#ambience.gain.gain.setTargetAtTime(
                this.#level,
                context.currentTime,
                0.035
            )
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
            }
            if (this.#paused || this.#context.state !== 'running') {
                this.#paused = false
                this.#resuming = this.#context.resume().catch(() => {})
            }
            if (this.#effects && !this.#buffers.has(EFFECTS))
                void this.#load(EFFECTS)
            if (this.#level && !this.#ambience && !this.#failed.has(AMBIENCE))
                void this.#startAmbience()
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
        const time = performance.now()
        const previous = this.#lastCue.get(name)
        const cooldown = ['ready', 'notice', 'error'].includes(name) ? 240 : 55
        if (previous !== undefined && time - previous < cooldown) return
        this.#lastCue.set(name, time)
        const request = {}
        this.#pending = request
        const buffer = await this.#load(EFFECTS)
        // Firefox can finish decoding the first cue before the audio device
        // is ready. Keep the same freshness and mute checks after resuming.
        if (context.state !== 'running') await this.#resuming
        if (
            !buffer ||
            this.#pending !== request ||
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

    /** Fade in the crossfaded loop, skipping the codec padding on both ends. */
    async #startAmbience() {
        const track = {}
        this.#ambience = track
        const buffer = await this.#load(AMBIENCE)
        if (this.#ambience !== track || !this.#level) return
        if (!buffer) {
            this.#ambience = null
            return
        }
        try {
            const context = this.#context
            const source = context.createBufferSource()
            const gain = context.createGain()
            gain.gain.setValueAtTime(0, context.currentTime)
            gain.gain.setTargetAtTime(this.#level, context.currentTime, 0.28)
            source.buffer = buffer
            source.loop = true
            // The first and last second duplicate the opposite edge of the loop.
            source.loopStart = 1
            source.loopEnd = 22
            source.connect(gain).connect(context.destination)
            source.start(0, source.loopStart)
            track.source = source
            track.gain = gain
        } catch {
            // Effects remain usable if this device cannot play the background.
            this.#ambience = null
        }
    }
}
