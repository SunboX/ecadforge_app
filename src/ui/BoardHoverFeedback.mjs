/**
 * Plays different cues when entering and selecting board objects. Both viewers already
 * pick objects for the cursor, so audio does not run another hit test.
 */
export class BoardHoverFeedback {
    #play
    /** @type {WeakMap<HTMLCanvasElement, { pending: boolean, hovering: boolean }>} */
    #canvases = new WeakMap()

    /** @param {(cue: string) => void} play Request an interaction cue. */
    constructor(play) {
        this.#play = play
    }

    /** @param {Document} documentRef Page hosting the board views. */
    bind(documentRef) {
        documentRef.addEventListener('pcb-measure-point', () =>
            this.#play('tap')
        )
        for (const [type, action] of [
            ['pcb-object-hover', 'Hover'],
            ['pcb-object-select', 'Select']
        ]) {
            documentRef.addEventListener(type, ({ detail }) => {
                if (detail === 'component' || detail === 'net')
                    this.#play(detail + action)
            })
        }
        // Bubble after the viewer has queued its own animation-frame pick.
        documentRef.addEventListener('pointermove', (event) => {
            if (
                event.isTrusted &&
                event.pointerType === 'mouse' &&
                !event.buttons &&
                event.target?.classList?.contains('scene-3d__canvas')
            )
                this.#checkCursor(event.target)
        })
        documentRef.addEventListener('pointerout', ({ target }) =>
            this.#canvases.delete(target)
        )
    }

    /**
     * The viewer exposes a clickable region through its cursor class. A
     * redraw or pointer release alone must not trigger the sound.
     * @param {HTMLCanvasElement} canvas Canvas under the moving mouse.
     */
    #checkCursor(canvas) {
        const state = this.#canvases.get(canvas) || {
            pending: false,
            hovering: false
        }
        if (state.pending) return
        state.pending = true
        this.#canvases.set(canvas, state)
        canvas.ownerDocument.defaultView.requestAnimationFrame(() => {
            if (this.#canvases.get(canvas) !== state) return
            state.pending = false
            const hovering =
                canvas.isConnected &&
                canvas.classList.contains('is-over-component')
            if (hovering && !state.hovering) this.#play('componentHover')
            state.hovering = hovering
        })
    }
}
