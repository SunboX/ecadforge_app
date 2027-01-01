import {
    PcbScene3dCopperDetailFilter,
    PcbScene3dMaskCoveredCopperMaterial
} from 'pcb-scene3d-viewer/scene3d'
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
 *
 * @typedef {{ color: number, vias: boolean }} CoveredCopper Packed color of copper under the solder mask, and whether the mask covers vias.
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
     * Resolves how copper under the solder mask looks, by the rules of the 3D
     * view: as the board of the picture with a hint of copper.
     * @param {{ board?: { surfaceColor?: number | null }, detail?: { vias?: object[] } } | null | undefined} [sceneDescription] Prepared scene.
     * @returns {CoveredCopper | null} Null for a source that says nothing on its mask, whose copper is bare.
     */
    static coveredCopper(sceneDescription) {
        const detail = sceneDescription?.detail
        if (
            !detail ||
            PcbScene3dCopperDetailFilter.resolve(sceneDescription) === detail
        ) {
            return null
        }

        return {
            color: PcbScene3dMaskCoveredCopperMaterial.resolveColor(
                Number.parseInt(
                    PcbBoardArtworkStyles.boardColor(sceneDescription).slice(1),
                    16
                )
            ),
            // The drawings tell neither covered vias from bare ones nor those
            // that reach the face from buried ones. Bare vias hide their place
            // in the picture below bodies of their own.
            vias:
                PcbScene3dCopperDetailFilter.resolveCoveredStandaloneVias(
                    sceneDescription
                ).length > 0
        }
    }

    /**
     * Builds the stylesheet of a picture: the drawing rules of the page and
     * the colors of a real board.
     * @param {{ styleSheets?: Iterable<CSSStyleSheet> } | null | undefined} page Document with the stylesheets of the app.
     * @param {{ showNotes?: boolean, boardColor?: string, coveredCopper?: CoveredCopper | null }} [options] Whether notes stay visible, the color of the bare board, and the look of copper under its mask.
     * @returns {string}
     */
    static render(page, options = {}) {
        return [
            ...PcbDrawingPageStyles.rules(page),
            PcbBoardArtworkStyles.#palette(
                options.boardColor || BOARD_COLOR,
                options.coveredCopper || null
            ),
            ...(options.showNotes === true
                ? []
                : ['.pcb-svg .pcb-note{display:none!important;}'])
        ].join('\n')
    }

    /**
     * Builds the colors of a real board. Marks that only help while working
     * with a view are hidden.
     * @param {string} boardColor Color of the bare board.
     * @param {CoveredCopper | null} coveredCopper Look of copper under the mask.
     * @returns {string}
     */
    static #palette(boardColor, coveredCopper) {
        const coveredColor = coveredCopper
            ? '#' + coveredCopper.color.toString(16).padStart(6, '0')
            : COPPER_COLOR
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
            '--pcb-mask-covered-fill': coveredColor,
            '--pcb-mask-covered-track-color': coveredColor,
            '--pcb-mask-covered-pad-fill': coveredColor,
            '--pcb-via-ring-fill': COPPER_COLOR,
            '--pcb-via-hole-fill': HOLE_COLOR,
            '--pcb-footprint-fill': SILKSCREEN_COLOR,
            '--pcb-footprint-track-color': SILKSCREEN_COLOR,
            '--pcb-text-knockout-fill': SILKSCREEN_COLOR,
            '--pcb-component-text': SILKSCREEN_COLOR
        }
        const hidden = [
            '.pcb-copper--subsurface',
            // Only tells where copper may flow. The poured areas are shapes of
            // their own.
            '.pcb-polygon',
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
            coveredCopper
                ? PcbBoardArtworkStyles.#coveredShapes(
                      coveredColor,
                      coveredCopper.vias
                  )
                : '',
            ".pcb-svg--kicad .pcb-label[data-layer$='.Cu']{" +
                `stroke:${coveredColor}!important;}`,
            // The view draws these lines in pixels, a board has them in
            // millimeters.
            '.pcb-svg--circuitjson .pcb-silkscreen{' +
                `stroke:${SILKSCREEN_COLOR}!important;` +
                'vector-effect:none!important;}',
            '.pcb-svg--circuitjson text.pcb-silkscreen{' +
                `fill:${SILKSCREEN_COLOR}!important;stroke:none!important;}`,
            '.pcb-svg--circuitjson .pcb-copper-text{' +
                `fill:${coveredColor}!important;stroke:none!important;}`,
            '.pcb-svg--circuitjson .pcb-cutout{' +
                `fill:${boardColor}!important;stroke:none!important;}`
        ].join('\n')
    }

    /**
     * Colors everything on copper but pads. Pads share their variables with
     * tracks, so the shapes get values of their own. Gerber drawings mark bare
     * copper, which has variables of its own.
     * @param {string} color Color of copper under the mask.
     * @param {boolean} withVias Whether the mask covers vias.
     * @returns {string}
     */
    static #coveredShapes(color, withVias) {
        const shapes = [
            '.pcb-track',
            '.pcb-segment',
            '.pcb-arc',
            '.pcb-zone',
            '.pcb-fill',
            '.pcb-region',
            '.pcb-drawing--copper',
            '.pcb-barcode__bars--copper',
            '.pcb-copper-texts .pcb-text',
            '.pcb-copper-texts .pcb-text__knockout-fill'
        ]
        const vias = ['.pcb-via', '.pcb-via__pad']
        const variables = [
            '--pcb-surface-fill',
            '--pcb-surface-track-color',
            '--pcb-copper-fill',
            '--pcb-copper-solid-fill',
            '--pcb-track-color',
            '--pcb-via-ring-fill'
        ]
        return (
            [...shapes, ...(withVias ? vias : [])]
                .map((selector) => `.pcb-svg ${selector}`)
                .join(',') +
            '{' +
            variables.map((name) => `${name}:${color};`).join('') +
            '}'
        )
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
