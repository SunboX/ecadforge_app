import { SchematicDrawingFrame } from '../core/SchematicDrawingFrame.mjs'
import { SvgMarkupScanner } from '../core/SvgMarkupScanner.mjs'
import { EcadDocumentConnectivity } from '../core/ecad/EcadDocumentConnectivity.mjs'
import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import { NetHighlightStyle } from './NetHighlightStyle.mjs'
import { SchematicMarkupTools } from './SchematicMarkupTools.mjs'
import { SchematicSheetDrawing } from './SchematicSheetDrawing.mjs'
import { SvgAffineMatrix } from './SvgAffineMatrix.mjs'
import { SvgTagAttributes } from './SvgTagAttributes.mjs'
import { SvgViewBoxParser } from './SvgViewBoxParser.mjs'

/**
 * Renders the hit targets of schematic nets and the marks of selected ones.
 */
export class SchematicNetHighlightRenderer {
    /**
     * Adds schematic net hit targets and a selected net overlay.
     * @param {string} markup Rendered schematic markup.
     * @param {object} documentModel Document model.
     * @param {string} selectedNetName Selected net name.
     * @returns {string}
     */
    static inject(markup, documentModel, selectedNetName) {
        return new SchematicSheetDrawing(markup, {
            nets: this.resolve(markup, documentModel)
        })
            .select('', selectedNetName)
            .toString()
    }

    /**
     * Resolves the selectable nets of a sheet.
     * @param {string} markup Rendered schematic markup.
     * @param {object} documentModel Document model.
     * @returns {import('./SchematicSheetDrawing.mjs').SchematicOverlay | null} `null` for a sheet without drawn nets.
     */
    static resolve(markup, documentModel) {
        const canonical =
            EcadFormatRegistry.isCircuitJsonDocument(documentModel)
        const schematic = documentModel?.schematic
        const nets = Array.isArray(schematic?.nets) ? schematic.nets : []
        const directCoordinates =
            canonical ||
            EcadFormatRegistry.sourceFormatForDocument(documentModel) ===
                'kicad'
        const overlays = canonical
            ? this.#resolveCanonicalNetOverlays(markup, documentModel)
            : this.#resolveNetOverlays(schematic, nets, directCoordinates)
        if (!overlays.length) return null

        const veil = this.#renderVeil(markup)
        return {
            style: this.#renderNetHighlightStyle(),
            targets: this.#renderNetHitTargets(overlays, directCoordinates),
            marks: (name) =>
                overlays
                    .filter((overlay) => overlay.name === name)
                    .map((overlay, index) => ({
                        markup: this.#renderNetHighlight(
                            overlay,
                            // Disconnected pieces of the same net share one veil.
                            index === 0 ? veil : ''
                        )
                    }))
        }
    }

    /**
     * Resolves canonical schematic geometry through shared CircuitJSON
     * connectivity instead of requiring a parser-specific schematic model.
     * @param {string} markup Rendered schematic markup.
     * @param {object} documentModel Canonical CircuitJSON document.
     * @returns {{ name: string, paths: string[] }[]}
     */
    static #resolveCanonicalNetOverlays(markup, documentModel) {
        const connectivity = EcadDocumentConnectivity.resolve(documentModel)
        const netsById = new Map(
            connectivity.nets.map((net) => [String(net.id || ''), net])
        )
        const tracesById = new Map(
            connectivity.traces.map((trace) => [String(trace.id || ''), trace])
        )
        const pathsByName = new Map()
        const traces = EcadFormatRegistry.circuitJsonElementsForDocument(
            documentModel
        ).filter((element) => element?.type === 'schematic_trace')
        for (const element of SchematicDrawingFrame.rows(markup, traces)) {
            const sourceTraceId = String(element.source_trace_id || '')
            const trace = tracesById.get(sourceTraceId)
            if (!trace) continue
            const paths = (Array.isArray(element.edges) ? element.edges : [])
                .map((edge) => this.#resolveNetSegmentPath(edge, 0, true))
                .filter(Boolean)
            if (!paths.length) continue

            for (const sourceNetId of trace.sourceNetIds || []) {
                const net = netsById.get(String(sourceNetId || ''))
                const name = String(net?.name || net?.id || '').trim()
                if (!name) continue
                if (!pathsByName.has(name)) pathsByName.set(name, [])
                pathsByName.get(name).push(...paths)
            }
        }
        return [...pathsByName].map(([name, paths]) => ({ name, paths }))
    }

    /**
     * Resolves click/highlight overlays for schematic nets.
     * @param {object} schematic Schematic model.
     * @param {any[]} nets Net metadata.
     * @param {boolean} isKicad Whether the document uses direct coordinates.
     * @returns {{ name: string, paths: string[] }[]}
     */
    static #resolveNetOverlays(schematic, nets, isKicad) {
        const contentHeight = this.#resolveContentHeight(schematic, isKicad)
        return nets
            .map((net) => {
                const name = String(
                    net?.name || net?.label || net?.netName || ''
                ).trim()
                const paths = this.#netSegments(net)
                    .map((segment) =>
                        this.#resolveNetSegmentPath(
                            segment,
                            contentHeight,
                            isKicad
                        )
                    )
                    .filter(Boolean)
                return name && paths.length ? { name, paths } : null
            })
            .filter(Boolean)
    }

    /**
     * Returns segment-like rows from one net.
     * @param {any} net Net metadata.
     * @returns {any[]}
     */
    static #netSegments(net) {
        return [
            ...(Array.isArray(net?.segments) ? net.segments : []),
            ...(Array.isArray(net?.wires) ? net.wires : []),
            ...(Array.isArray(net?.lines) ? net.lines : [])
        ]
    }

    /**
     * Resolves one schematic net segment to an SVG path.
     * @param {any} segment Net segment metadata.
     * @param {number} contentHeight Rendered content height.
     * @param {boolean} isKicad Whether coordinates are direct.
     * @returns {string}
     */
    static #resolveNetSegmentPath(segment, contentHeight, isKicad) {
        const points = this.#resolveNetSegmentPoints(segment)
            .map((point) => this.#renderedPoint(point, contentHeight, isKicad))
            .filter(
                (point) => Number.isFinite(point.x) && Number.isFinite(point.y)
            )
        if (points.length < 2) return ''

        return points
            .map(
                (point, index) =>
                    (index === 0 ? 'M' : 'L') +
                    SchematicMarkupTools.formatNumber(point.x) +
                    ' ' +
                    SchematicMarkupTools.formatNumber(point.y)
            )
            .join(' ')
    }

    /**
     * Resolves a segment's authored points.
     * @param {any} segment Net segment metadata.
     * @returns {{ x: number, y: number }[]}
     */
    static #resolveNetSegmentPoints(segment) {
        if (Array.isArray(segment?.points)) {
            return segment.points
        }

        const start = segment?.start || segment?.from
        const end = segment?.end || segment?.to
        if (start && end) {
            return [start, end]
        }

        return [
            { x: segment?.x1, y: segment?.y1 },
            { x: segment?.x2, y: segment?.y2 }
        ]
    }

    /**
     * Projects one authored point into rendered schematic coordinates.
     * @param {{ x?: number, y?: number }} point Source point.
     * @param {number} contentHeight Rendered content height.
     * @param {boolean} isKicad Whether coordinates are direct.
     * @returns {{ x: number, y: number }}
     */
    static #renderedPoint(point, contentHeight, isKicad) {
        return {
            x: Number(point?.x),
            y: this.#projectY(Number(point?.y), contentHeight, isKicad)
        }
    }

    /**
     * Renders all invisible net click targets.
     * @param {{ name: string, paths: string[] }[]} overlays Net overlays.
     * @param {boolean} isKicad Whether the document uses direct coordinates.
     * @returns {string}
     */
    static #renderNetHitTargets(overlays, isKicad) {
        return (
            '<g class="schematic-net-hit-targets">' +
            overlays
                .map((overlay) =>
                    this.#renderNetPaths(
                        overlay,
                        'schematic-net-hit-target',
                        isKicad ? 2.8 : 10
                    )
                )
                .join('') +
            '</g>'
        )
    }

    /**
     * Covers the sheet in drawing coordinates. Percentages would follow the
     * current viewport and leave parts uncovered after zooming or panning.
     * @param {string} markup Original drawing before any viewport changes.
     * @returns {string}
     */
    static #renderVeil(markup) {
        const svg = SvgMarkupScanner.startTag(markup, 'svg')?.text
        const box = SvgViewBoxParser.parse(
            SvgTagAttributes.text(svg, 'viewBox')
        )
        if (!box) return ''

        // The wires lie inside the renderer's scaled and translated group.
        // Express the original view box in the same coordinates as the wires.
        const group =
            SchematicMarkupTools.findGroup(markup, 'schematic-scene') ??
            SchematicMarkupTools.findGroup(markup, 'schematic-content')
        const matrix = SvgAffineMatrix.parse(
            SvgTagAttributes.text(group?.[0], 'transform')
        )
        if (!matrix?.a || !matrix.d) return ''

        const x = (box.minX - matrix.e) / matrix.a
        const y = (box.minY - matrix.f) / matrix.d
        return (
            '<rect class="schematic-net-highlight__veil" aria-hidden="true"' +
            ` x="${x}" y="${y}" width="${box.width / matrix.a}" height="${box.height / matrix.d}"/>`
        )
    }

    /**
     * The stroke widths are screen pixels in every format. Keep a solid
     * center even when a wire falls between two rows of pixels.
     * @param {{ name: string, paths: string[] }} overlay Net overlay.
     * @param {string} veil Background below the selected wires.
     * @returns {string}
     */
    static #renderNetHighlight(overlay, veil) {
        return (
            '<g class="schematic-net-highlight" data-schematic-net-name="' +
            SchematicMarkupTools.escapeHtml(overlay.name) +
            '">' +
            veil +
            this.#renderNetPathElements(
                overlay.paths,
                'schematic-net-highlight__glow',
                6
            ) +
            this.#renderNetPathElements(
                overlay.paths,
                'schematic-net-highlight__trace',
                3
            ) +
            '</g>'
        )
    }

    /**
     * Renders one net hit target group.
     * @param {{ name: string, paths: string[] }} overlay Net overlay.
     * @param {string} className Group class name.
     * @param {number} strokeWidth Hit stroke width.
     * @returns {string}
     */
    static #renderNetPaths(overlay, className, strokeWidth) {
        return (
            '<g class="' +
            className +
            '" data-schematic-net-name="' +
            SchematicMarkupTools.escapeHtml(overlay.name) +
            '">' +
            this.#renderNetPathElements(
                overlay.paths,
                className + '__path',
                strokeWidth
            ) +
            '</g>'
        )
    }

    /**
     * Renders SVG path elements for net geometry.
     * @param {string[]} paths SVG path data.
     * @param {string} className Path class name.
     * @param {number} strokeWidth Stroke width.
     * @returns {string}
     */
    static #renderNetPathElements(paths, className, strokeWidth) {
        return paths
            .map(
                (path) =>
                    '<path class="' +
                    className +
                    '" d="' +
                    SchematicMarkupTools.escapeHtml(path) +
                    '" stroke-width="' +
                    SchematicMarkupTools.formatNumber(strokeWidth) +
                    '"/>'
            )
            .join('')
    }

    /**
     * Renders the SVG-local net highlight CSS.
     * @returns {string}
     */
    static #renderNetHighlightStyle() {
        const rules =
            '.schematic-svg .schematic-net-hit-target {' +
            'pointer-events: stroke;cursor: pointer;}' +
            '.schematic-svg .schematic-net-hit-target__path {' +
            'fill: none;stroke: transparent;pointer-events: stroke;' +
            'stroke-linecap: round;stroke-linejoin: round;' +
            'vector-effect: non-scaling-stroke;}' +
            '.schematic-svg .schematic-net-highlight {' +
            'pointer-events: stroke;cursor: pointer;}' +
            `.schematic-svg .schematic-net-highlight__veil { ${NetHighlightStyle.VEIL} }` +
            '.schematic-svg .schematic-net-highlight__glow {' +
            `fill: none;stroke: ${NetHighlightStyle.EDGE};pointer-events: none;` +
            'stroke-linecap: round;stroke-linejoin: round;' +
            'vector-effect: non-scaling-stroke;' +
            'filter: drop-shadow(0 0 1.4px rgba(27, 191, 227, 0.68)) drop-shadow(0 0 3px rgba(27, 191, 227, 0.32));}' +
            '.schematic-svg .schematic-net-highlight__trace {' +
            `fill: none;stroke: ${NetHighlightStyle.COLOR};` +
            'stroke-linecap: round;stroke-linejoin: round;' +
            'vector-effect: non-scaling-stroke;}'

        return (
            '<style class="schematic-net-highlight-style">' +
            SchematicMarkupTools.escapeHtml(rules) +
            '</style>'
        )
    }

    /**
     * Projects source Y coordinates into rendered group coordinates.
     * @param {number} y Source y-coordinate.
     * @param {number} contentHeight Rendered content height.
     * @param {boolean} isKicad Whether coordinates are direct.
     * @returns {number}
     */
    static #projectY(y, contentHeight, isKicad) {
        return isKicad ? y : contentHeight - y
    }

    /**
     * Resolves content height used by the active schematic renderer.
     * @param {object} schematic Schematic model.
     * @param {boolean} isKicad Whether coordinates are direct.
     * @returns {number}
     */
    static #resolveContentHeight(schematic, isKicad) {
        const sheet = schematic?.sheet || {}
        if (isKicad) {
            return Math.max(Number(sheet.height || 100), 1)
        }

        const width = Math.max(Number(sheet.width || 1000), 100)
        const height = Math.max(Number(sheet.height || 700), 100)
        const margin = Math.max(Number(sheet.marginWidth || 20), 10)
        const sourceWidth = Number(sheet.sourceWidth || 0)
        const sourceHeight = Number(sheet.sourceHeight || 0)
        if (
            !sheet.borderOn ||
            sheet.paperSize ||
            width !== sourceWidth ||
            height !== sourceHeight ||
            height <= margin * 2
        ) {
            return height
        }

        return height + margin
    }
}
