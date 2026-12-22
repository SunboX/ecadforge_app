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
     * @returns {string}
     */
    static render() {
        return (
            '.pcb-svg [data-pcb-net-name] {' +
            ' transition: opacity 120ms ease, stroke 120ms ease, fill 120ms ease; }' +
            '.pcb-svg .pcb-net-highlight {' +
            ' opacity: 1 !important; stroke: ' +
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
