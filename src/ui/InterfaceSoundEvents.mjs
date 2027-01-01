/** Controls whose own behaviour or context calls for silence. */
const QUIET =
    '[disabled], [aria-disabled="true"], [data-analytics-consent], [data-analytics-settings]'

/** Mutually exclusive choices, including the files shown as pressed buttons. */
const TABS =
    '[data-view], [data-view-chip], [role="tab"], [data-pcb-view-side], ' +
    '[data-gerber-render-mode], .document-rail__item, .viewer-sidebar__row--button[data-document-id]'

/**
 * Maps deliberate control activations and settled app messages to sound cues.
 * The engine owns playback, including mute, visibility and browser permissions.
 */
export class InterfaceSoundEvents {
    #play
    #parseStatus

    /**
     * @param {Document} documentRef Browser document.
     * @param {import('../core/AppState.mjs').AppState} state Viewer state.
     * @param {{ activate: () => void, play: (cue: string) => void }} sound Audio callbacks.
     */
    constructor(documentRef, state, { activate, play }) {
        this.#play = play
        // Capture before the clicked tab or button is replaced or toggled.
        for (const type of ['pointerdown', 'keydown', 'click', 'change']) {
            documentRef.addEventListener(
                type,
                (event) => {
                    const { target } = event
                    if (
                        !event.isTrusted ||
                        event.repeat ||
                        event.button > 0 ||
                        !target?.closest ||
                        target.closest(QUIET)
                    )
                        return

                    if (type !== 'change') activate()
                    if (target.closest('#soundControl')) return
                    if (type === 'click') this.#click(target)
                    if (type === 'change') this.#change(target)
                },
                true
            )
        }
        state.subscribe((snapshot, paths) => this.#status(snapshot, paths))
    }

    /**
     * Handles direct messages such as a finished export or a failed measurement.
     * @param {{ message: string, status: string }} notice Message from AppView.
     */
    notify({ message, status }) {
        if (!message?.trim()) return
        if (status === 'error') this.#play('error')
        else if (status === 'ready') this.#play('notice')
    }

    /**
     * A single click covers keyboard, touch and mouse activation, even on icons.
     * @param {Element} target Click target.
     */
    #click(target) {
        const button = target.closest(
            'button, [role="button"], [data-local-open], ' + TABS
        )
        if (!button) return
        if (button.matches(TABS)) {
            if (
                !button.matches('[aria-selected="true"], [aria-pressed="true"]')
            )
                this.#play('view')
            return
        }

        const pressed = button.getAttribute('aria-pressed')
        if (pressed === 'true' || pressed === 'false') {
            this.#play(pressed === 'true' ? 'off' : 'on')
        } else {
            this.#play('tap')
        }
    }

    /**
     * Native switches report their actual value once, also when a label was used.
     * @param {HTMLInputElement | HTMLSelectElement} target Changed control.
     */
    #change(target) {
        if (target.matches('input[type="checkbox"]'))
            this.#play(target.checked ? 'on' : 'off')
        else if (target.matches('select, input[type="radio"]'))
            this.#play('tap')
    }

    /**
     * Ignore the initial snapshot, progress and incidental redraws. Deferred files
     * of an open project repeat its ready message without another loading phase.
     * @param {{ parseStatus: string, statusMessage: string, documentModel: object | null }} snapshot Viewer state.
     * @param {PropertyKey[][] | null} paths Fields written by this change.
     */
    #status(snapshot, paths) {
        const wasLoading = this.#parseStatus === 'loading'
        this.#parseStatus = snapshot.parseStatus
        if (
            !paths?.some(([root]) => root === 'statusMessage') ||
            !snapshot.statusMessage.trim()
        )
            return

        if (snapshot.parseStatus === 'error') this.#play('error')
        else if (
            wasLoading &&
            snapshot.parseStatus === 'ready' &&
            snapshot.documentModel
        )
            this.#play('ready')
    }
}
