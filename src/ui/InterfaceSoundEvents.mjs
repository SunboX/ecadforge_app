import { BoardHoverFeedback } from './BoardHoverFeedback.mjs'

/** Consent gestures may start the audio context, but never play a cue. */
const CONSENT = '[data-analytics-consent], [data-analytics-settings]'
const DISABLED = '[disabled], [aria-disabled="true"], [inert]'
const QUIET = DISABLED + ', ' + CONSENT

/** Mutually exclusive choices, including the files shown as pressed buttons. */
const TABS =
    '[data-view], [data-view-chip], [role="tab"], [data-pcb-view-side], ' +
    '[data-gerber-render-mode], [data-scene-3d-preset], .document-rail__item, ' +
    '.viewer-sidebar__row--button[data-document-id]'

const EDITORS =
    'textarea, input:not([type]), input[type="text"], input[type="search"], ' +
    'input[type="number"], input[type="url"]'
const ACTIONS =
    'button, [role="button"], [data-local-open], a[href], [role="link"], summary, ' +
    '[role="switch"]:not(input), [role="separator"][tabindex], ' +
    `input[type="submit"], input[type="button"], ${EDITORS}, ${TABS}`
const CHOICES =
    'select, input[type="checkbox"], input[type="radio"], input[type="range"], ' +
    'input[type="file"], input[type="color"]'
const HOVER_TARGETS =
    `${ACTIONS}, ${CHOICES}, label, ` +
    '[data-schematic-component-key], [data-schematic-net-name]'

/**
 * Maps mouse entry, control activations and settled app messages to sound cues.
 * The engine owns playback, including mute, visibility and browser permissions.
 */
export class InterfaceSoundEvents {
    #player
    #parseStatus
    #entered = null

    /**
     * @param {Document} documentRef Browser document.
     * @param {import('../core/AppState.mjs').AppState} state Viewer state.
     * @param {Pick<import('./SoundPlayer.mjs').SoundPlayer, 'activate' | 'play' | 'setLoading'>} player Audio feedback.
     */
    constructor(documentRef, state, player) {
        this.#player = player
        new BoardHoverFeedback((cue) => this.#player.play(cue)).bind(
            documentRef
        )
        // The SVG controller has already rejected pans and cancelled taps.
        documentRef.addEventListener(
            'schematic-object-select',
            ({ detail }) => {
                if (detail === 'sheet') this.#player.play('view')
                else if (detail === 'component' || detail === 'net')
                    this.#player.play(detail + 'Select')
            }
        )
        documentRef.addEventListener(
            'pointerover',
            (event) => this.#hover(event),
            true
        )
        // A layout change under a stationary mouse can also fire pointerover.
        // Confirm entry on the accompanying movement before playing a sound.
        documentRef.addEventListener(
            'pointermove',
            (event) => {
                if (
                    !this.#entered ||
                    !event.isTrusted ||
                    event.pointerType !== 'mouse'
                )
                    return
                const { node, cue } = this.#entered
                this.#entered = null
                if (!event.buttons && event.target === node)
                    this.#player.play(cue)
            },
            true
        )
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
                        target.closest(DISABLED)
                    )
                        return

                    if (type === 'pointerdown') this.#entered = null
                    if (type !== 'change') this.#player.activate()
                    if (target.closest('#soundControl, ' + CONSENT)) return
                    if (type === 'click') this.#click(target)
                    if (type === 'change') this.#change(target)
                },
                true
            )
        }
        state.subscribe((snapshot, paths) => this.#status(snapshot, paths))
    }

    /**
     * Only a mouse entering a new control can request a cue. Hover never
     * attempts to unlock audio, and dragging across controls stays silent.
     * @param {PointerEvent} event Delegated pointer entry.
     */
    #hover(event) {
        if (!event.isTrusted || event.pointerType !== 'mouse') return
        this.#entered = null
        if (event.buttons) return
        const target = InterfaceSoundEvents.#hoverTarget(event.target)
        if (!target) return
        const previous = InterfaceSoundEvents.#hoverTarget(event.relatedTarget)
        if (target.key === previous?.key) return
        this.#entered = { node: event.target, cue: target.cue }
    }

    /**
     * The export buttons carry component IDs too, but do not select a part.
     * @param {Element} control Sidebar button.
     * @returns {'component' | 'net' | null} Type of the selectable row.
     */
    static #rowKind(control) {
        if (
            control.matches(
                '[data-pcb-component-key]:not([data-selected-part-export-format])'
            )
        )
            return 'component'
        if (control.matches('[data-pcb-net-key]')) return 'net'
        return null
    }

    /**
     * Share one identity across a label and its control, and across the
     * visible geometry, hit area and selection overlay of a schematic item.
     * @param {EventTarget | null} node Current or previous pointer target.
     * @returns {{ key: Element | string, cue: string } | null} Control or schematic object.
     */
    static #hoverTarget(node) {
        const target = node?.closest?.(HOVER_TARGETS)
        if (!target || target.closest(QUIET)) return null
        if (target.matches('label')) {
            const control = target.control
            return control?.matches(CHOICES + ', ' + EDITORS) &&
                !control.closest(QUIET)
                ? { key: control, cue: 'hover' }
                : null
        }
        const component = target.getAttribute('data-schematic-component-key')
        if (component) {
            return {
                key: 'component:' + component,
                cue: target.hasAttribute('data-schematic-sheet-file')
                    ? 'hover'
                    : 'componentHover'
            }
        }
        const net = target.getAttribute('data-schematic-net-name')
        if (net) return { key: 'net:' + net, cue: 'netHover' }
        const kind = InterfaceSoundEvents.#rowKind(target)
        return { key: target, cue: kind ? kind + 'Hover' : 'hover' }
    }

    /**
     * Handles direct messages such as a finished export or a failed measurement.
     * @param {{ message: string, status: string }} notice Message from AppView.
     */
    notify({ message, status }) {
        if (!message?.trim()) return
        if (status === 'error') this.#player.play('error')
        else if (status === 'ready') this.#player.play('notice')
    }

    /**
     * A single click covers keyboard, touch and mouse activation, even on icons.
     * @param {Element} target Click target.
     */
    #click(target) {
        const button = target.closest(ACTIONS)
        if (!button) return
        const kind = InterfaceSoundEvents.#rowKind(button)
        if (kind) {
            this.#player.play(kind + 'Select')
            return
        }
        if (button.matches(TABS)) {
            if (
                !button.matches('[aria-selected="true"], [aria-pressed="true"]')
            )
                this.#player.play('view')
            return
        }

        const pressed = button.getAttribute(
            button.matches('[role="switch"]') ? 'aria-checked' : 'aria-pressed'
        )
        if (pressed === 'true' || pressed === 'false') {
            this.#player.play(pressed === 'true' ? 'off' : 'on')
        } else {
            this.#player.play('tap')
        }
    }

    /**
     * Native switches report their actual value once, also when a label was used.
     * @param {HTMLInputElement | HTMLSelectElement} target Changed control.
     */
    #change(target) {
        if (target.matches('input[type="checkbox"]'))
            this.#player.play(target.checked ? 'on' : 'off')
        else if (
            target.matches(
                'select, input[type="radio"], input[type="range"], input[type="color"]'
            )
        )
            this.#player.play('tap')
    }

    /**
     * Track the active project’s worksheet even when the status text is unchanged.
     * Deferred files of an open project repeat its ready message without a new load.
     * @param {{ parseStatus: string, statusMessage: string, documentModel: object | null, externalWorksheet?: { loading?: boolean } | null }} snapshot Viewer state.
     * @param {PropertyKey[][] | null} paths Fields written by this change.
     */
    #status(snapshot, paths) {
        this.#player.setLoading(
            'worksheet',
            Boolean(snapshot.externalWorksheet?.loading)
        )
        const wasLoading = this.#parseStatus === 'loading'
        this.#parseStatus = snapshot.parseStatus
        if (
            !paths?.some(([root]) => root === 'statusMessage') ||
            !snapshot.statusMessage.trim()
        )
            return

        if (snapshot.parseStatus === 'error') this.#player.play('error')
        else if (
            wasLoading &&
            snapshot.parseStatus === 'ready' &&
            snapshot.documentModel
        )
            this.#player.play('ready')
    }
}
