import { SvgFadeCss } from '../core/SvgFadeCss.mjs'
import { NetHighlightStyle } from './NetHighlightStyle.mjs'

const HOVER_COLOR = 'rgba(27, 191, 227, 0.94)'
const EXCLUDE_DRILLS = ':not(.pcb-pad-drill, .pcb-via-drill)'

/**
 * Renders SVG-local CSS rules for PCB net highlights.
 */
export class PcbNetHighlightCssRenderer {
    /**
     * Renders SVG-local CSS rules for PCB net highlights.
     *
     * Tracks show their net through the stroke, pads and vias through the fill.
     * Some renderers draw pads and vias as groups whose copper shape carries a
     * fill of its own, so the group color never reaches it and the shape has to
     * be addressed directly. Drill holes keep their color in every format.
     *
     * The colors change at once. A fade would paint the whole board again for
     * each of its steps, and a net runs all over it.
     *
     * Only the copies above the veil take the brighter selection color.
     * @returns {string}
     */
    static render() {
        return (
            `.pcb-svg .pcb-net-highlight { ${SvgFadeCss.OPAQUE} }` +
            this.#colors('.pcb-svg', HOVER_COLOR) +
            this.#renderSpotlight() +
            this.#colors(
                '.pcb-svg .pcb-net-spotlight__copper',
                NetHighlightStyle.COLOR
            )
        )
    }

    /**
     * Colors tracks and the copper of grouped and ungrouped pads and vias.
     * @param {string} scope Selector of the drawing or selection layer.
     * @param {string} color Highlight color.
     * @returns {string}
     */
    static #colors(scope, color) {
        const net = scope + ' .pcb-net-highlight'
        return (
            `${net}${EXCLUDE_DRILLS} { stroke: ${color} !important; }` +
            `${net}:is(.pcb-pad, .pcb-via), ` +
            `${net} :is(.pcb-pad__ring, .pcb-via__pad, .pcb-via)` +
            ` { fill: ${color} !important; stroke: ${color} !important; }`
        )
    }

    /**
     * Renders the rules of the layer that lifts a selected net out of the
     * board. The veil has the color behind the drawing, so that everything
     * below it fades in both themes. The glow is as wide on the screen at any
     * zoom, which makes thin tracks visible on a whole board.
     *
     * Groups keep the opacity that hides the far side of a board out of the
     * way only below the veil.
     * @returns {string}
     */
    static #renderSpotlight() {
        return (
            '.pcb-svg .pcb-net-spotlight,' +
            ' .pcb-svg .pcb-net-spotlight * { pointer-events: none !important; }' +
            `.pcb-svg .pcb-net-spotlight__veil { ${NetHighlightStyle.VEIL} }` +
            '.pcb-svg .pcb-net-spotlight g { opacity: 1; }' +
            '.pcb-svg .pcb-net-spotlight > .pcb-net-spotlight__glow { opacity: 0.85; }' +
            '.pcb-svg .pcb-net-spotlight__glow :is(.pcb-net-highlight, .pcb-net-highlight *)' +
            EXCLUDE_DRILLS +
            ' {' +
            ` stroke: ${NetHighlightStyle.EDGE} !important;` +
            ' stroke-width: 8px !important; vector-effect: non-scaling-stroke; }'
        )
    }
}
