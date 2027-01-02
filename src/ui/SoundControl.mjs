const KEY = 'ecadforge.sound'
const DEFAULTS = { enabled: true, effects: 35, ambient: false, level: 30 }

/** Header controls for the shared mixer. Settings never touch viewer state. */
export class SoundControl {
    #storage
    #player
    #root
    #button
    #panel
    #master
    #effects
    #ambient
    #level
    #preview

    /**
     * @param {Document} documentRef Viewer page.
     * @param {{storage: Storage | null, player: import('./SoundPlayer.mjs').SoundPlayer}} options Browser services.
     */
    constructor(documentRef, { storage, player }) {
        this.#storage = storage
        this.#player = player
        this.#root = documentRef.querySelector('#soundControl')
        if (!this.#root) return
        this.#button = this.#root.querySelector('#soundButton')
        this.#panel = this.#root.querySelector('#soundPanel')
        this.#master = this.#panel.querySelector('#soundEnabled')
        this.#effects = this.#panel.querySelector('#soundEffects')
        this.#ambient = this.#panel.querySelector('#soundAmbient')
        this.#level = this.#panel.querySelector('#soundAmbienceLevel')
        this.#preview = this.#panel.querySelector('#soundPreview')
        this.#show(false)
        this.#restore()
        this.#bindPanel(documentRef)
        this.#panel.addEventListener('input', () => this.#update())
        this.#panel.addEventListener('change', (event) => {
            this.#save()
            if (this.#preview.disabled) return
            if (event.target === this.#ambient)
                this.#player.play(this.#ambient.checked ? 'on' : 'off')
            else if (
                event.target === this.#master ||
                event.target === this.#effects
            )
                this.#player.play('on')
        })
        this.#preview.addEventListener('click', () =>
            this.#player.play('ready')
        )
        documentRef.defaultView?.addEventListener?.('storage', (event) => {
            if (
                event.storageArea === storage &&
                (event.key === KEY || event.key === null)
            )
                this.#restore()
        })
    }

    /** @param {Document} documentRef Root for outside clicks and keyboard focus. */
    #bindPanel(documentRef) {
        this.#button.addEventListener('click', () => {
            // A mouse click in WebKit need not focus a button. Keep Escape
            // and subsequent Tab presses inside the mixer after opening.
            const open = this.#panel.hidden
            this.#show(open)
            if (open) this.#button.focus()
            this.#player.play('tap')
        })
        this.#root.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || this.#panel.hidden) return
            event.preventDefault()
            event.stopPropagation()
            this.#show(false)
            this.#button.focus()
        })
        for (const type of ['pointerdown', 'focusin']) {
            documentRef.addEventListener(
                type,
                (event) => {
                    if (
                        !this.#panel.hidden &&
                        !this.#root.contains(event.target)
                    )
                        this.#show(false)
                },
                true
            )
        }
    }

    /** @param {boolean} open Whether to show the mixer. */
    #show(open) {
        this.#panel.hidden = !open
        this.#button.setAttribute('aria-expanded', String(open))
    }

    /** Keep working in memory if persistence is unavailable. */
    #save() {
        try {
            this.#storage?.setItem(KEY, JSON.stringify(this.#settings))
        } catch {
            // The live controls already hold the current values.
        }
    }

    /** Read preferences, discarding malformed fields independently. */
    #restore() {
        let saved
        try {
            saved = JSON.parse(this.#storage?.getItem(KEY) ?? 'null')
        } catch {
            // Storage may be restricted or contain an invalid record.
        }
        const settings = { ...DEFAULTS }
        for (const [key, value] of Object.entries(DEFAULTS)) {
            const entry = saved?.[key]
            if (
                typeof value === 'boolean'
                    ? typeof entry === 'boolean'
                    : Number.isInteger(entry) && entry >= 0 && entry <= 100
            )
                settings[key] = entry
        }
        this.#master.checked = settings.enabled
        this.#effects.value = String(settings.effects)
        this.#ambient.checked = settings.ambient
        this.#level.value = String(settings.level)
        this.#update()
    }

    /** @returns {{enabled: boolean, effects: number, ambient: boolean, level: number}} Current mixer settings. */
    get #settings() {
        return {
            enabled: this.#master.checked,
            effects: Number(this.#effects.value),
            ambient: this.#ambient.checked,
            level: Number(this.#level.value)
        }
    }

    /** Refresh level readouts and playback without discarding muted values. */
    #update() {
        const settings = this.#settings
        const { enabled, effects, ambient, level } = settings
        this.#root.classList.toggle(
            'is-muted',
            !enabled || (!effects && !(ambient && level))
        )
        this.#effects.disabled = !enabled
        this.#ambient.disabled = !enabled
        this.#level.disabled = !enabled || !ambient
        this.#preview.disabled = !enabled || !effects
        this.#panel.querySelector('#soundEffectsValue').textContent =
            effects + '%'
        this.#panel.querySelector('#soundAmbienceLevelValue').textContent =
            level + '%'
        this.#player.configure(settings)
    }
}
