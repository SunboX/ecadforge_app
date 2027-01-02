import { EcadPcbNetIdentity } from '../core/ecad/EcadPcbNetIdentity.mjs'

/**
 * Reports interactions with picked geometry that has no separate DOM target.
 * A component under the pointer takes precedence over its pad's net.
 */
export class BoardObjectEvents {
    #node
    #hovered = ''

    /** @param {HTMLElement} node Board view containing the pick. */
    constructor(node) {
        this.#node = node
    }

    /**
     * @param {MouseEvent} event Movement over the drawing.
     * @param {object | null} component Clickable component candidate.
     * @param {object | null} net Clickable net candidate.
     */
    hover(event, component, net) {
        if (!event.isTrusted || event.sourceCapabilities?.firesTouchEvents)
            return
        this.#emit('pcb-object-hover', component, net)
    }

    /** End the current hover on exit or a change to measurement mode. */
    leave() {
        this.#hovered = ''
    }

    /** Report a point accepted by the active measurement tool. */
    measure() {
        this.#node.dispatchEvent?.(
            new Event('pcb-measure-point', { bubbles: true })
        )
    }

    /**
     * @param {object | null} component Selected component.
     * @param {object | null} [net] Selected net.
     */
    select(component, net = null) {
        this.#emit('pcb-object-select', component, net)
    }

    /**
     * Keep object identifiers local. The page only needs the kind of target.
     * @param {string} type Board event.
     * @param {object | null} component Component pick.
     * @param {object | null} net Net pick.
     */
    #emit(type, component, net) {
        const componentKey = String(component?.componentKey || '').trim()
        const detail = componentKey ? 'component' : 'net'
        const key = componentKey || EcadPcbNetIdentity.candidateKey(net)
        if (type === 'pcb-object-hover') {
            const identity = key ? detail + ':' + key : ''
            if (identity === this.#hovered) return
            this.#hovered = identity
        }
        if (key)
            this.#node.dispatchEvent?.(
                new CustomEvent(type, { bubbles: true, detail })
            )
    }
}
