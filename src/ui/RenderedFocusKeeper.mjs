/** Names controls that take each other's place, such as show and hide. */
const FOCUS_KEY = 'data-focus-key'

/**
 * Keeps the keyboard focus on a control while its container is rendered again.
 * Replaced markup drops the focus to the page otherwise, so every key press on
 * a control would send the visitor back to the start of the page.
 */
export class RenderedFocusKeeper {
    /**
     * Renders a container and gives the focus to the new version of the
     * control that had it.
     * @template T
     * @param {HTMLElement | null | undefined} container Container that is rendered again.
     * @param {() => T} render Replaces the content of the container.
     * @returns {T}
     */
    static keep(container, render) {
        const focused = RenderedFocusKeeper.#capture(container)
        const result = render()
        if (focused) RenderedFocusKeeper.#restore(container, focused)
        return result
    }

    /**
     * Remembers the focused control of a container.
     * @param {HTMLElement | null | undefined} container Container node.
     * @returns {{ control: any, tagName: string, identity: Map<string, string>, index: number, showsRing: boolean, caret: number[] | null } | null}
     */
    static #capture(container) {
        const control = container?.ownerDocument?.activeElement
        if (
            !control ||
            control === container ||
            !container.contains?.(control)
        ) {
            return null
        }
        return {
            control,
            tagName: control.tagName,
            identity: RenderedFocusKeeper.#identity(control),
            index: RenderedFocusKeeper.#controls(
                container,
                control.tagName
            ).indexOf(control),
            showsRing: Boolean(control.matches?.(':focus-visible')),
            caret: RenderedFocusKeeper.#caret(control)
        }
    }

    /**
     * Focuses the new version of a remembered control.
     * @param {HTMLElement} container Container node.
     * @param {{ control: any, tagName: string, identity: Map<string, string>, index: number, showsRing: boolean, caret: number[] | null }} focused Remembered control.
     * @returns {void}
     */
    static #restore(container, focused) {
        // Nothing is lost when the control stayed or the focus moved on.
        if (container.contains?.(focused.control)) return
        const active = container.ownerDocument.activeElement
        if (active && active !== container.ownerDocument.body) return

        const control = RenderedFocusKeeper.#find(container, focused)
        if (!control) return
        control.focus({
            preventScroll: true,
            focusVisible: focused.showsRing
        })
        if (focused.caret) control.setSelectionRange?.(...focused.caret)
    }

    /**
     * Finds the control with the same identity. A single changed value is
     * allowed, since a control can state what it does next. Among equal
     * candidates the one at the old position is taken.
     * @param {HTMLElement} container Container node.
     * @param {{ tagName: string, identity: Map<string, string>, index: number }} focused Remembered control.
     * @returns {any}
     */
    static #find(container, focused) {
        let best = null
        let bestRank = [Infinity, Infinity]
        const controls = RenderedFocusKeeper.#controls(
            container,
            focused.tagName
        )
        controls.forEach((control, index) => {
            const changes = RenderedFocusKeeper.#changes(
                focused.identity,
                RenderedFocusKeeper.#identity(control)
            )
            const rank = [changes, Math.abs(index - focused.index)]
            if (
                rank[0] < bestRank[0] ||
                (rank[0] === bestRank[0] && rank[1] < bestRank[1])
            ) {
                best = control
                bestRank = rank
            }
        })
        const allowed = Math.min(1, Math.max(0, focused.identity.size - 1))
        return bestRank[0] <= allowed ? best : null
    }

    /**
     * Returns all elements of one kind in document order.
     * @param {HTMLElement} container Container node.
     * @param {string} tagName Element name.
     * @returns {any[]}
     */
    static #controls(container, tagName) {
        return [...(container.querySelectorAll?.(tagName) || [])]
    }

    /**
     * Returns the attributes that tell a control apart from others.
     * @param {{ attributes?: Iterable<{ name: string, value: string }> }} control Control node.
     * @returns {Map<string, string>}
     */
    static #identity(control) {
        const attributes = [...(control.attributes || [])]
        const key = attributes.find(({ name }) => name === FOCUS_KEY)
        return new Map(
            (key
                ? [key]
                : attributes.filter(
                      ({ name }) => name === 'id' || name.startsWith('data-')
                  )
            ).map(({ name, value }) => [name, value])
        )
    }

    /**
     * Counts the changed values of two identities. Controls with other
     * attributes are of another kind.
     * @param {Map<string, string>} before Remembered identity.
     * @param {Map<string, string>} after Candidate identity.
     * @returns {number}
     */
    static #changes(before, after) {
        if (before.size !== after.size) return Infinity
        let changes = 0
        for (const [name, value] of before) {
            if (!after.has(name)) return Infinity
            if (after.get(name) !== value) changes += 1
        }
        return changes
    }

    /**
     * Returns the selected range of a text field.
     * @param {{ selectionStart?: number | null, selectionEnd?: number | null }} control Control node.
     * @returns {number[] | null}
     */
    static #caret(control) {
        const start = control.selectionStart
        const end = control.selectionEnd
        return Number.isInteger(start) && Number.isInteger(end)
            ? [start, end]
            : null
    }
}
