import { SvgFadeCss } from '../core/SvgFadeCss.mjs'

const HIGHLIGHT_COLOR = 'rgba(27, 191, 227, 0.94)'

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
     * @returns {string}
     */
    static render() {
        return (
            '.pcb-svg .pcb-net-highlight { ' +
            SvgFadeCss.OPAQUE +
            ' stroke: ' +
            HIGHLIGHT_COLOR +
            ' !important; }' +
            '.pcb-svg .pcb-net-highlight:is(.pcb-pad, .pcb-via),' +
            ' .pcb-svg .pcb-net-highlight :is(.pcb-pad__ring, .pcb-via__pad, .pcb-via) {' +
            ' fill: ' +
            HIGHLIGHT_COLOR +
            ' !important; stroke: ' +
            HIGHLIGHT_COLOR +
            ' !important; }'
        )
    }
}
