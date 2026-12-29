/** Colors shared by the SVG drawings of a board and its schematic. */
export class NetHighlightStyle {
    /** Color of the selected copper and wires. */
    static COLOR = '#00dcff'

    /** A contrasting edge keeps the bright center visible on light paper. */
    static EDGE = 'var(--net-highlight-edge, #0059ad)'

    /** A transparent layer of canvas color lets clicks reach the drawing. */
    static VEIL =
        'fill: var(--canvas, #fdfbf8); fill-opacity: var(--net-veil-opacity, 0.4); ' +
        'stroke: none; pointer-events: none;'
}
