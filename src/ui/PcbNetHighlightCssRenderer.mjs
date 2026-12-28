import { SvgFadeCss } from '../core/SvgFadeCss.mjs'

const HIGHLIGHT_COLOR = 'rgba(27, 191, 227, 0.94)'

/** Shapes that carry the color of a pad or a via. */
const COPPER_SHAPES =
    '.pcb-svg .pcb-net-highlight:is(.pcb-pad, .pcb-via),' +
    ' .pcb-svg .pcb-net-highlight :is(.pcb-pad__ring, .pcb-via__pad, .pcb-via)'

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
     * The copies in the spotlight of a selected net take the same colors.
     * @returns {string}
     */
    static render() {
        return (
            '.pcb-svg .pcb-net-highlight { ' +
            SvgFadeCss.OPAQUE +
            ' stroke: ' +
            HIGHLIGHT_COLOR +
            ' !important; }' +
            COPPER_SHAPES +
            ' { fill: ' +
            HIGHLIGHT_COLOR +
            ' !important; stroke: ' +
            HIGHLIGHT_COLOR +
            ' !important; }' +
            PcbNetHighlightCssRenderer.#renderSpotlight()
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
            '.pcb-svg .pcb-net-spotlight__veil {' +
            ' fill: var(--canvas, #fdfbf8); fill-opacity: 0.68; stroke: none; }' +
            '.pcb-svg .pcb-net-spotlight g { opacity: 1; }' +
            '.pcb-svg .pcb-net-spotlight > .pcb-net-spotlight__glow { opacity: 0.4; }' +
            '.pcb-svg .pcb-net-spotlight__glow :is(.pcb-net-highlight, .pcb-net-highlight *) {' +
            ' stroke-width: 7px !important; vector-effect: non-scaling-stroke; }'
        )
    }
}
