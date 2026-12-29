import { PcbNetSpotlight } from './PcbNetSpotlight.mjs'
import { PcbViewMount } from './PcbViewMount.mjs'
import { SvgPaintCover } from './SvgPaintCover.mjs'

// Separate drills must follow their copper into the spotlight in drawing order.
const NET_HIGHLIGHT_SELECTOR =
    '[data-pcb-net-name]:is(.pcb-track, .pcb-segment, .pcb-arc, .pcb-pad, .pcb-via, .pcb-via-group, .pcb-via-drill, .pcb-pad-drill)'

/**
 * State of one mounted drawing.
 * @typedef {object} NetHighlightState
 * @property {string} activeNetName Net whose shapes are colored.
 * @property {string} spotlightNetName Selected net, which also lies above the dimmed drawing.
 * @property {{ x: number, y: number, width: number, height: number } | null} area Area of the drawing before anybody zooms.
 * @property {Map<string, Element[]>} nodesByNetName Shapes by net.
 */

/**
 * Applies lightweight DOM updates for PCB net hover and selection feedback. A
 * net under the pointer only gets its color, while a selected one stands out
 * against the rest of the board.
 */
export class PcbHoveredNetHighlighter {
    /** @type {WeakMap<SVGSVGElement | HTMLElement, NetHighlightState>} */
    static #svgStates = new WeakMap()

    /**
     * Updates only the previous and current net primitives in the mounted SVG.
     * @param {HTMLElement} contentNode PCB view mount node.
     * @param {string} selectedNetName Persistently selected net name.
     * @param {string} hoveredNetName Transient hovered net name.
     * @returns {boolean} Whether the mounted SVG supported the update.
     */
    static update(contentNode, selectedNetName, hoveredNetName) {
        const svgNode = contentNode.querySelector('.pcb-svg')
        if (!svgNode || typeof svgNode.querySelectorAll !== 'function') {
            return false
        }

        const activeNetName = selectedNetName || hoveredNetName
        const state = PcbHoveredNetHighlighter.#stateFor(svgNode)
        if (activeNetName !== state.activeNetName) {
            PcbHoveredNetHighlighter.#setHighlighted(
                state.nodesByNetName.get(state.activeNetName),
                false
            )
            PcbHoveredNetHighlighter.#setHighlighted(
                state.nodesByNetName.get(activeNetName),
                true
            )
            state.activeNetName = activeNetName
            contentNode
                .querySelector('.pcb-view')
                ?.setAttribute?.('data-pcb-hover-net-name', hoveredNetName)
        }
        if (selectedNetName !== state.spotlightNetName) {
            state.spotlightNetName = selectedNetName
            PcbNetSpotlight.show(
                svgNode,
                state.nodesByNetName.get(selectedNetName) || [],
                state.area,
                PcbViewMount.firstMark(svgNode)
            )
        }
        return true
    }

    /**
     * Builds or returns the per-SVG primitive index and active highlight state.
     * @param {SVGSVGElement | HTMLElement} svgNode Mounted PCB SVG.
     * @returns {NetHighlightState} Indexed state.
     */
    static #stateFor(svgNode) {
        const existing = PcbHoveredNetHighlighter.#svgStates.get(svgNode)
        if (existing) return existing

        const nodesByNetName = new Map()
        svgNode.querySelectorAll(NET_HIGHLIGHT_SELECTOR).forEach((node) => {
            const netName = String(
                node.getAttribute?.('data-pcb-net-name') || ''
            ).trim()
            if (!netName) return

            const nodes = nodesByNetName.get(netName) || []
            nodes.push(node)
            nodesByNetName.set(netName, nodes)
        })
        const state = {
            activeNetName: '',
            spotlightNetName: '',
            area: SvgPaintCover.areaOf(svgNode),
            nodesByNetName
        }
        PcbHoveredNetHighlighter.#svgStates.set(svgNode, state)
        return state
    }

    /**
     * Toggles the static highlight class for one net's primitives.
     * @param {Element[] | undefined} nodes Net primitives.
     * @param {boolean} highlighted Whether the net is active.
     * @returns {void}
     */
    static #setHighlighted(nodes, highlighted) {
        nodes?.forEach((node) => {
            if (highlighted) {
                node.classList?.add('pcb-net-highlight')
                return
            }
            node.classList?.remove('pcb-net-highlight')
        })
    }
}
