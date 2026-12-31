import { PcbDrawingPageStyles } from './PcbDrawingPageStyles.mjs'

// The colors of the exported board, copper and silkscreen as a screen shows
// them. The picture lies under these parts and continues them.
const BOARD_COLOR = '#3f9a76'
const COPPER_COLOR = '#edcf62'
const SILKSCREEN_COLOR = '#fbfaf3'
const HOLE_COLOR = '#1d2622'

/**
 * Provides the stylesheet of the board artwork. A picture stands alone, so it
 * cannot use the stylesheet of the page.
 */
export class PcbBoardArtworkStyles {
    /**
     * Resolves the color of the bare board: the solder mask that the board
     * file states, as the 3D view and the exported body show it, or green.
     * @param {{ board?: { surfaceColor?: number | null } } | null | undefined} [sceneDescription] Prepared scene.
     * @returns {string} CSS color.
     */
    static boardColor(sceneDescription) {
        const color = sceneDescription?.board?.surfaceColor
        return Number.isInteger(color) && color >= 0 && color <= 0xffffff
            ? '#' + color.toString(16).padStart(6, '0')
            : BOARD_COLOR
    }

    /**
     * Builds the stylesheet of a picture: the drawing rules of the page and
     * the colors of a real board.
     * @param {{ styleSheets?: Iterable<CSSStyleSheet> } | null | undefined} page Document with the stylesheets of the app.
     * @param {{ showNotes?: boolean, boardColor?: string }} [options] Whether notes stay visible, and the color of the bare board.
     * @returns {string}
     */
    static render(page, options = {}) {
        return [
            ...PcbDrawingPageStyles.rules(page),
            PcbBoardArtworkStyles.#palette(options.boardColor || BOARD_COLOR),
            ...(options.showNotes === true
                ? []
                : ['.pcb-svg .pcb-note{display:none!important;}'])
        ].join('\n')
    }

    /**
     * Builds the colors of a real board. Marks that only help while working
     * with a view are hidden.
     * @param {string} boardColor Color of the bare board.
     * @returns {string}
     */
    static #palette(boardColor) {
        const variables = {
            '--canvas': boardColor,
            '--pcb-board-fill': boardColor,
            '--pcb-board-stroke': boardColor,
            '--pcb-surface-copper-fill': COPPER_COLOR,
            '--pcb-surface-fill': COPPER_COLOR,
            '--pcb-surface-track-color': COPPER_COLOR,
            '--pcb-copper-fill': COPPER_COLOR,
            '--pcb-copper-solid-fill': COPPER_COLOR,
            '--pcb-track-color': COPPER_COLOR,
            '--pcb-through-hole-pad-fill': COPPER_COLOR,
            '--pcb-exposed-copper-fill': COPPER_COLOR,
            '--pcb-exposed-copper-stroke': COPPER_COLOR,
            '--pcb-mask-covered-fill': COPPER_COLOR,
            '--pcb-mask-covered-track-color': COPPER_COLOR,
            '--pcb-mask-covered-pad-fill': COPPER_COLOR,
            '--pcb-via-ring-fill': COPPER_COLOR,
            '--pcb-via-hole-fill': HOLE_COLOR,
            '--pcb-footprint-fill': SILKSCREEN_COLOR,
            '--pcb-footprint-track-color': SILKSCREEN_COLOR,
            '--pcb-text-knockout-fill': SILKSCREEN_COLOR,
            '--pcb-component-text': SILKSCREEN_COLOR
        }
        const hidden = [
            '.pcb-copper--subsurface',
            '.pcb-component',
            '.pcb-reference',
            '.pcb-keepout',
            '.pcb-courtyard',
            '.pcb-fabrication',
            '.pcb-solder-mask',
            '.pcb-solder-paste',
            '.pcb-dimension',
            '.pcb-ratsnest',
            '.pcb-ratsnest-line',
            '.pcb-route-hint',
            '.pcb-breakout-point',
            '.pcb-panel-outline',
            '.pcb-groups',
            '.pcb-group-outline',
            '.pcb-diagnostics',
            '.pcb-diagnostic-marker',
            '.pcb-anchor-offsets',
            '.pcb-anchor-offset',
            '.pcb-trace-lengths',
            '.pcb-trace-length-label',
            '.pcb-detail-layers',
            '.pcb-pad-mask-layers',
            '.gerber-role-fabrication-layer',
            '.gerber-role-drill-map'
        ]

        return [
            // The classes of the view stand on one group, named twice to win
            // against the rules of every format.
            '.pcb-svg.pcb-svg.pcb-svg.pcb-svg{' +
                Object.entries(variables)
                    .map(([name, value]) => `${name}:${value};`)
                    .join('') +
                'font-family:sans-serif;}',
            hidden.map((selector) => `.pcb-svg ${selector}`).join(',') +
                '{display:none!important;}',
            PcbBoardArtworkStyles.#hiddenKicadCopper() +
                '{display:none!important;}',
            ".pcb-svg--kicad .pcb-label[data-layer$='.Cu']{" +
                `stroke:${COPPER_COLOR}!important;}`,
            // The view draws these lines in pixels, a board has them in
            // millimeters.
            '.pcb-svg--circuitjson .pcb-silkscreen{' +
                `stroke:${SILKSCREEN_COLOR}!important;` +
                'vector-effect:none!important;}',
            '.pcb-svg--circuitjson text.pcb-silkscreen{' +
                `fill:${SILKSCREEN_COLOR}!important;stroke:none!important;}`,
            '.pcb-svg--circuitjson .pcb-copper-text{' +
                `fill:${COPPER_COLOR}!important;stroke:none!important;}`,
            '.pcb-svg--circuitjson .pcb-cutout{' +
                `fill:${boardColor}!important;stroke:none!important;}`
        ].join('\n')
    }

    /**
     * Selects the copper of the other side and of the inner layers in KiCad
     * drawings, which mark the layer on every shape. Only drilled pads go
     * through the board, all others lie on one side of it.
     * @returns {string}
     */
    static #hiddenKicadCopper() {
        return [
            ['top', 'B.Cu', '31', ''],
            ['bottom', 'F.Cu', '0', ":not([data-pad-layers*='B.Cu'])"]
        ]
            .flatMap(([side, layer, layerId, unlessShown]) => {
                const view = `.pcb-svg--kicad.pcb-svg--${side}`
                const pad = `${view} .pcb-pad:not([data-pad-type$='thru_hole'])`
                return [
                    `${view} [data-layer='${layer}']:not(.pcb-pad)`,
                    `${view} [data-layer^='In'][data-layer$='.Cu']`,
                    `${pad}[data-layer-id='${layerId}']`,
                    `${pad}[data-layer-key^='In']${unlessShown}`
                ]
            })
            .join(',')
    }
}
