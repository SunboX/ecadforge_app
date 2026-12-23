import { EcadPcbPrimitives } from '../core/ecad/EcadPcbPrimitives.mjs'
import { PcbBoardFrame } from '../core/PcbBoardFrame.mjs'
import { UiText } from './UiText.mjs'

// Sizes on the screen in pixels. `PcbMeasurementLayout` keeps them at any zoom.
const HANDLE_RADIUS = 4.5
const SNAP_TARGET_RADIUS = 2.5
// Shown at the same time. Points beyond them are found, too.
const SNAP_TARGET_LIMIT = 160

/**
 * Renders PCB measurement toolbar controls, the marks of a measurement in the
 * drawing, and the buttons for a measured area over it.
 *
 * Measured points are board points in millimeters, whatever the drawing uses.
 */
export class PcbMeasurementRenderer {
    /**
     * Renders measurement tool buttons.
     * @param {string} activeTool Active measurement mode.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static renderToolbarButtons(activeTool, translate) {
        return [
            PcbMeasurementRenderer.#renderButton(
                'distance',
                activeTool,
                translate('pcbView.measureDistance')
            ),
            PcbMeasurementRenderer.#renderButton(
                'bounds',
                activeTool,
                translate('pcbView.measureBounds')
            ),
            PcbMeasurementRenderer.#renderButton(
                'clear',
                activeTool,
                translate('pcbView.measureClear')
            )
        ].join('')
    }

    /**
     * Injects the marks of a measurement into a rendered SVG and puts the
     * buttons for a measured area behind it. In the drawing, the buttons would
     * be zoomed with it, and a touch on them would move the board.
     * @param {string} markup PCB SVG markup.
     * @param {{ tool: string, mode: string, start: object | null, end: object | null }} measurement Measurement state.
     * @param {object | object[] | null} [documentModel] Active document model.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @param {object | null} [interactionModel] Prepared interaction model.
     * @returns {string}
     */
    static injectOverlay(
        markup,
        measurement,
        documentModel = null,
        translate = null,
        interactionModel = null
    ) {
        const { marks, tools } = PcbMeasurementRenderer.renderParts(
            markup,
            measurement,
            documentModel,
            translate,
            interactionModel
        )

        return (
            (marks
                ? String(markup).replace(/<\/svg>/, () => marks + '</svg>')
                : markup) + tools
        )
    }

    /**
     * Renders the marks of a measurement, which lie in the drawing, and the
     * buttons for a measured area, which lie behind it.
     * @param {string} markup PCB SVG markup.
     * @param {{ tool: string, mode: string, start: object | null, end: object | null }} measurement Measurement state.
     * @param {object | object[] | null} [documentModel] Active document model.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @param {object | null} [interactionModel] Prepared interaction model.
     * @returns {{ marks: string, tools: string }}
     */
    static renderParts(
        markup,
        measurement,
        documentModel = null,
        translate = null,
        interactionModel = null
    ) {
        if (!measurement?.tool && !measurement?.mode) {
            return { marks: '', tools: '' }
        }

        const frame = PcbBoardFrame.resolve(markup, documentModel)
        return {
            marks:
                PcbMeasurementRenderer.#snapTargetsOverlay(
                    measurement,
                    documentModel,
                    interactionModel,
                    frame
                ) + PcbMeasurementRenderer.#renderOverlay(measurement, frame),
            tools: PcbMeasurementRenderer.#renderTools(
                measurement,
                translate,
                frame
            )
        }
    }

    /**
     * Normalizes measurement state for rendering.
     * @param {object | null | undefined} measurement Measurement candidate.
     * @returns {{ tool: string, mode: string, start: object | null, end: object | null }}
     */
    static normalize(measurement) {
        return {
            tool: ['distance', 'bounds'].includes(measurement?.tool)
                ? String(measurement.tool)
                : '',
            mode: ['distance', 'bounds'].includes(measurement?.mode)
                ? String(measurement.mode)
                : '',
            start: PcbMeasurementRenderer.#point(measurement?.start),
            end: PcbMeasurementRenderer.#point(measurement?.end)
        }
    }

    /**
     * Renders one measurement button.
     * @param {'distance' | 'bounds' | 'clear'} tool Tool id.
     * @param {string} activeTool Active tool id.
     * @param {string} label Accessible label.
     * @returns {string}
     */
    static #renderButton(tool, activeTool, label) {
        const isActive = tool === activeTool && tool !== 'clear'
        return (
            '<button class="scene-3d__preset pcb-view__measure-tool' +
            (isActive ? ' is-active' : '') +
            '" type="button" data-pcb-measure-tool="' +
            tool +
            '" aria-label="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '" title="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '" aria-pressed="' +
            (isActive ? 'true' : 'false') +
            '">' +
            PcbMeasurementRenderer.#icon(tool) +
            '</button>'
        )
    }

    /**
     * Renders an icon for one measurement tool.
     * @param {string} tool Tool id.
     * @returns {string}
     */
    static #icon(tool) {
        if (tool === 'bounds') {
            return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><rect x="4" y="5" width="10" height="8" rx="1.2"></rect><path d="M4 3v12M14 3v12"></path></svg>'
        }
        if (tool === 'clear') {
            return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><path d="M5 5l8 8M13 5l-8 8"></path></svg>'
        }
        return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><path d="M4 13L14 5"></path><circle cx="4" cy="13" r="1.6"></circle><circle cx="14" cy="5" r="1.6"></circle></svg>'
    }

    /**
     * Renders measurement overlay markup.
     * @param {{ tool: string, start: object | null, end: object | null }} measurement Measurement state.
     * @param {PcbBoardFrame} frame Frame of the drawing.
     * @returns {string}
     */
    static #renderOverlay(measurement, frame) {
        const tool = String(measurement?.tool || '').trim()
        const start = PcbMeasurementRenderer.#point(measurement?.start)
        const end = PcbMeasurementRenderer.#point(measurement?.end)
        if (!tool || !start) return ''
        if (!end) {
            return PcbMeasurementRenderer.#pointOverlay(frame.toDrawing(start))
        }
        return tool === 'bounds'
            ? PcbMeasurementRenderer.#boundsOverlay(start, end, frame)
            : PcbMeasurementRenderer.#distanceOverlay(start, end, frame)
    }

    /**
     * Renders visible snap targets while a measurement mode is active.
     * @param {{ mode: string }} measurement Measurement state.
     * @param {object | object[] | null} documentModel Active document model.
     * @param {object | null} interactionModel Prepared interaction model.
     * @param {PcbBoardFrame} frame Frame of the drawing.
     * @returns {string}
     */
    static #snapTargetsOverlay(
        measurement,
        documentModel,
        interactionModel,
        frame
    ) {
        if (
            !String(measurement?.mode || '').trim() ||
            (!documentModel && !interactionModel)
        ) {
            return ''
        }

        const anchors = PcbMeasurementRenderer.#uniqueAnchors(
            (interactionModel ?? EcadPcbPrimitives.resolve(documentModel))
                .anchors,
            SNAP_TARGET_LIMIT
        )
        if (!anchors.length) return ''

        return (
            '<g class="pcb-measurement-snap-targets" aria-hidden="true">' +
            anchors
                .map((anchor) =>
                    PcbMeasurementRenderer.#mark(
                        frame.toDrawing(anchor.point),
                        '<circle class="pcb-measurement-snap-target" r="' +
                            SNAP_TARGET_RADIUS +
                            '"></circle>'
                    )
                )
                .join('') +
            '</g>'
        )
    }

    /**
     * Returns the first snap anchors that differ in their rounded place.
     * @param {object[]} anchors Snap anchors.
     * @param {number} limit Largest number of anchors.
     * @returns {object[]}
     */
    static #uniqueAnchors(anchors, limit) {
        const seen = new Set()
        const unique = []
        for (const anchor of Array.isArray(anchors) ? anchors : []) {
            const point = PcbMeasurementRenderer.#point(anchor?.point)
            if (!point) continue
            const key =
                PcbMeasurementRenderer.#svgNumber(point.x) +
                ',' +
                PcbMeasurementRenderer.#svgNumber(point.y)
            if (seen.has(key)) continue
            seen.add(key)
            unique.push({ ...anchor, point })
            if (unique.length === limit) break
        }
        return unique
    }

    /**
     * Renders a pending measurement point.
     * @param {{ x: number, y: number }} point Drawn start point.
     * @returns {string}
     */
    static #pointOverlay(point) {
        return (
            '<g class="pcb-measurement-overlay" aria-hidden="true">' +
            PcbMeasurementRenderer.#handle(point) +
            '</g>'
        )
    }

    /**
     * Renders a distance measurement overlay.
     * @param {{ x: number, y: number }} start Start point on the board.
     * @param {{ x: number, y: number }} end End point on the board.
     * @param {PcbBoardFrame} frame Frame of the drawing.
     * @returns {string}
     */
    static #distanceOverlay(start, end, frame) {
        const distance = Math.hypot(end.x - start.x, end.y - start.y)
        const from = frame.toDrawing(start)
        const to = frame.toDrawing(end)
        const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
        return (
            '<g class="pcb-measurement-overlay" data-pcb-measurement-distance="' +
            PcbMeasurementRenderer.#dataNumber(distance) +
            '" aria-hidden="true"><line class="pcb-measurement-overlay__line" x1="' +
            PcbMeasurementRenderer.#svgNumber(from.x) +
            '" y1="' +
            PcbMeasurementRenderer.#svgNumber(from.y) +
            '" x2="' +
            PcbMeasurementRenderer.#svgNumber(to.x) +
            '" y2="' +
            PcbMeasurementRenderer.#svgNumber(to.y) +
            '"></line>' +
            PcbMeasurementRenderer.#handle(from) +
            PcbMeasurementRenderer.#handle(to) +
            PcbMeasurementRenderer.#label(
                middle,
                PcbMeasurementRenderer.#labelNumber(distance)
            ) +
            '</g>'
        )
    }

    /**
     * Renders a bounds measurement overlay. The drawing shows the bounds where
     * they lie on the picture, the label states the values of the board.
     * @param {{ x: number, y: number }} start Start point on the board.
     * @param {{ x: number, y: number }} end End point on the board.
     * @param {PcbBoardFrame} frame Frame of the drawing.
     * @returns {string}
     */
    static #boundsOverlay(start, end, frame) {
        const width = Math.abs(end.x - start.x)
        const height = Math.abs(end.y - start.y)
        const drawn = frame.boundsToDrawing(
            PcbMeasurementRenderer.#bounds(start, end)
        )
        return (
            '<g class="pcb-measurement-overlay" data-pcb-measurement-width="' +
            PcbMeasurementRenderer.#dataNumber(width) +
            '" data-pcb-measurement-height="' +
            PcbMeasurementRenderer.#dataNumber(height) +
            '" aria-hidden="true"><rect class="pcb-measurement-overlay__bounds" x="' +
            PcbMeasurementRenderer.#svgNumber(drawn.x) +
            '" y="' +
            PcbMeasurementRenderer.#svgNumber(drawn.y) +
            '" width="' +
            PcbMeasurementRenderer.#svgNumber(drawn.width) +
            '" height="' +
            PcbMeasurementRenderer.#svgNumber(drawn.height) +
            '"></rect>' +
            PcbMeasurementRenderer.#handle(frame.toDrawing(start)) +
            PcbMeasurementRenderer.#handle(frame.toDrawing(end)) +
            PcbMeasurementRenderer.#label(
                {
                    x: drawn.x + drawn.width / 2,
                    y: drawn.y + drawn.height / 2
                },
                PcbMeasurementRenderer.#labelNumber(width) +
                    ' x ' +
                    PcbMeasurementRenderer.#labelNumber(height)
            ) +
            '</g>'
        )
    }

    /**
     * Resolves the bounds between two measured points.
     * @param {{ x: number, y: number }} start Start point on the board.
     * @param {{ x: number, y: number }} end End point on the board.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number }}
     */
    static #bounds(start, end) {
        return {
            minX: Math.min(start.x, end.x),
            minY: Math.min(start.y, end.y),
            maxX: Math.max(start.x, end.x),
            maxY: Math.max(start.y, end.y)
        }
    }

    /**
     * Places content that is drawn in pixels on a point of the drawing.
     * `PcbMeasurementLayout` finds it by its data attribute.
     * @param {{ x: number, y: number }} point Drawn point.
     * @param {string} content SVG markup around the origin.
     * @returns {string}
     */
    static #mark(point, content) {
        const position =
            PcbMeasurementRenderer.#svgNumber(point.x) +
            ' ' +
            PcbMeasurementRenderer.#svgNumber(point.y)
        return (
            '<g data-pcb-measure-mark="' +
            position +
            '" transform="translate(' +
            position +
            ')">' +
            content +
            '</g>'
        )
    }

    /**
     * Renders one endpoint handle.
     * @param {{ x: number, y: number }} point Drawn endpoint.
     * @returns {string}
     */
    static #handle(point) {
        return PcbMeasurementRenderer.#mark(
            point,
            '<circle class="pcb-measurement-overlay__handle" r="' +
                HANDLE_RADIUS +
                '"></circle>'
        )
    }

    /**
     * Renders measurement label text.
     * @param {{ x: number, y: number }} point Drawn center of the text.
     * @param {string} value Measured value in millimeters.
     * @returns {string}
     */
    static #label(point, value) {
        return PcbMeasurementRenderer.#mark(
            point,
            '<text class="pcb-measurement-overlay__label" text-anchor="middle" dominant-baseline="central">' +
                PcbMeasurementRenderer.#escapeHtml(value + ' mm') +
                '</text>'
        )
    }

    /**
     * Renders the buttons for a measured area.
     * @param {{ tool: string, start: object | null, end: object | null }} measurement Measurement state.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @param {PcbBoardFrame} frame Frame of the drawing.
     * @returns {string}
     */
    static #renderTools(measurement, translate, frame) {
        const start = PcbMeasurementRenderer.#point(measurement?.start)
        const end = PcbMeasurementRenderer.#point(measurement?.end)
        if (measurement?.tool !== 'bounds' || !start || !end) return ''

        const bounds = PcbMeasurementRenderer.#bounds(start, end)
        const drawn = frame.boundsToDrawing(bounds)
        return (
            '<div class="pcb-measurement-tools" role="group" aria-label="' +
            PcbMeasurementRenderer.#escapeHtml(
                UiText.translate(translate, 'pcbView.measureBounds')
            ) +
            '" data-pcb-measure-tools="' +
            [drawn.x, drawn.y, drawn.width, drawn.height]
                .map((value) => PcbMeasurementRenderer.#svgNumber(value))
                .join(' ') +
            '">' +
            PcbMeasurementRenderer.#copyButton(
                bounds,
                UiText.translate(translate, 'pcbView.copyMeasurementBounds')
            ) +
            PcbMeasurementRenderer.#actionButtons(bounds, translate) +
            '</div>'
        )
    }

    /**
     * Renders a copy button for completed bounds measurements.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Bounds on the board.
     * @param {string} label Accessible label.
     * @returns {string}
     */
    static #copyButton(bounds, label) {
        const value = ['minX', 'minY', 'maxX', 'maxY']
            .map(
                (name) =>
                    name +
                    ': ' +
                    PcbMeasurementRenderer.#labelNumber(bounds[name]) +
                    ' mm'
            )
            .join(', ')
        return (
            '<button class="pcb-measurement-copy" type="button" data-pcb-measure-copy="' +
            PcbMeasurementRenderer.#escapeHtml(value) +
            '" aria-label="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '" title="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '"><svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><rect x="6" y="5" width="8" height="10" rx="1"></rect><path d="M4 12V3h8"></path></svg></button>'
        )
    }

    /**
     * Renders workflow actions for completed bounds measurements.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Bounds on the board.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static #actionButtons(bounds, translate) {
        return [
            ['zoom', 'pcbView.zoomMeasurementBounds'],
            ['select', 'pcbView.selectMeasurementBounds'],
            ['export-svg', 'pcbView.exportMeasurementBoundsSvg'],
            ['export-png', 'pcbView.exportMeasurementBoundsPng']
        ]
            .map(([action, labelKey]) =>
                PcbMeasurementRenderer.#actionButton(
                    action,
                    bounds,
                    UiText.translate(translate, labelKey)
                )
            )
            .join('')
    }

    /**
     * Renders one bounds action button.
     * @param {string} action Action id.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Bounds on the board.
     * @param {string} label Accessible label.
     * @returns {string}
     */
    static #actionButton(action, bounds, label) {
        return (
            '<button class="pcb-measurement-action" type="button" data-pcb-measure-action="' +
            PcbMeasurementRenderer.#escapeHtml(action) +
            '" data-pcb-bounds-min-x="' +
            PcbMeasurementRenderer.#dataNumber(bounds.minX) +
            '" data-pcb-bounds-min-y="' +
            PcbMeasurementRenderer.#dataNumber(bounds.minY) +
            '" data-pcb-bounds-max-x="' +
            PcbMeasurementRenderer.#dataNumber(bounds.maxX) +
            '" data-pcb-bounds-max-y="' +
            PcbMeasurementRenderer.#dataNumber(bounds.maxY) +
            '" aria-label="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '" title="' +
            PcbMeasurementRenderer.#escapeHtml(label) +
            '">' +
            PcbMeasurementRenderer.#actionIcon(action) +
            '</button>'
        )
    }

    /**
     * Renders an icon for a bounds action.
     * @param {string} action Action id.
     * @returns {string}
     */
    static #actionIcon(action) {
        if (action === 'select') {
            return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><path d="M5 4h8v8H5z"></path><path d="m7 14 2-2 2 2"></path></svg>'
        }
        if (action === 'export-svg') {
            return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><path d="M9 3v8"></path><path d="m6 8 3 3 3-3"></path><path d="M4 14h10"></path></svg>'
        }
        if (action === 'export-png') {
            return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><rect x="4" y="4" width="10" height="10" rx="1"></rect><circle cx="7" cy="7" r="1"></circle><path d="m5 13 3-3 2 2 1-1 2 2"></path></svg>'
        }
        return '<svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16"><path d="M6 4h8v8"></path><path d="M14 4 5 13"></path><path d="M5 8v5h5"></path></svg>'
    }

    /**
     * Normalizes one point.
     * @param {object | null | undefined} point Point candidate.
     * @returns {{ x: number, y: number } | null}
     */
    static #point(point) {
        const x = Number(point?.x)
        const y = Number(point?.y)
        return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
    }

    /**
     * Formats one SVG numeric attribute.
     * @param {number} value Raw number.
     * @returns {string}
     */
    static #svgNumber(value) {
        const number = Number(value)
        return Number.isFinite(number)
            ? Number(number.toFixed(6)).toString()
            : '0'
    }

    /**
     * Formats one data attribute number.
     * @param {number} value Raw number.
     * @returns {string}
     */
    static #dataNumber(value) {
        return Number(Number(value).toFixed(6)).toString()
    }

    /**
     * Formats one visible measurement number.
     * @param {number} value Raw number.
     * @returns {string}
     */
    static #labelNumber(value) {
        const number = Number(value)
        return Number.isFinite(number) ? number.toFixed(2) : '0.00'
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
