import { SelectedPartAltiumExportAdapter } from 'altium-toolkit/extensions'
import { PcbPadLayers } from './PcbPadLayers.mjs'
import { SelectedPartAltiumModels } from './SelectedPartAltiumModels.mjs'
import { SelectedPartAltiumSymbol } from './SelectedPartAltiumSymbol.mjs'
import { SelectedPartAltiumTextAnchor } from './SelectedPartAltiumTextAnchor.mjs'
import { SelectedPartLibraryRows } from './SelectedPartLibraryRows.mjs'

/** Millimeters in a mil, the unit of footprints in Altium Designer. */
const MIL = 0.0254

/** Layers of pads by the side they are on. */
const COPPER_LAYERS = Object.freeze({ top: 1, bottom: 32, both: 74 })

/** Layers of drawings by the start of their row type: overlay, assembly, courtyard. */
const DRAWING_LAYERS = Object.freeze({
    pcb_silkscreen_: { top: 33, bottom: 34 },
    pcb_fabrication_note_: { top: 69, bottom: 70 },
    pcb_courtyard_: { top: 71, bottom: 72 }
})

/** Shapes of pads with round ends. */
const ROUND_PADS = new Set(['circle', 'oval', 'pill', 'rotated_pill'])

/**
 * Writes the Altium files of a part that CircuitJSON documents show.
 */
export class SelectedPartAltiumRowsExporter {
    /**
     * Builds the Altium entries of a part.
     * @param {{ reference: string, board: { elements: object[] } | null, drawings: { elements: object[], source: object }[] }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @param {object[]} models Packaged 3D models.
     * @param {string} partName Export artifact name.
     * @returns {{ entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[] }}
     */
    static export(part, model, models, partName) {
        const elements = part.board?.elements || []
        const placement = SelectedPartLibraryRows.placement(model, elements)
        const rows = SelectedPartLibraryRows.build(model, elements)
        const { entries } = SelectedPartAltiumExportAdapter.export(
            {
                designator: part.reference,
                symbol: SelectedPartAltiumSymbol.build(part, model, partName),
                footprint: {
                    name: partName,
                    component: { x: 0, y: 0, rotation: 0, layer: 'top' },
                    ...SelectedPartAltiumRowsExporter.#footprint(rows)
                },
                // The rows keep what the libraries have no record for.
                circuitJson: model
            },
            {
                models: SelectedPartAltiumModels.build(rows, models, placement),
                partName,
                libraryBasePath: 'altium',
                sourceBasePath: 'source'
            }
        )
        return { entries, diagnostics: [] }
    }

    /**
     * Converts the footprint into mil.
     * @param {object[]} rows Rows laid out as a library stores them.
     * @returns {{ pads: object[], tracks: object[], arcs: object[], fills: object[], texts: object[] }}
     */
    static #footprint(rows) {
        const footprint = {
            pads: [],
            tracks: [],
            arcs: [],
            fills: [],
            texts: []
        }
        for (const row of rows) {
            if (
                ['pcb_smtpad', 'pcb_plated_hole', 'pcb_hole'].includes(row.type)
            ) {
                footprint.pads.push(SelectedPartAltiumRowsExporter.#pad(row))
                continue
            }
            const layers = Object.entries(DRAWING_LAYERS).find(([prefix]) =>
                row.type.startsWith(prefix)
            )?.[1]
            if (!layers) continue
            SelectedPartAltiumRowsExporter.#draw(
                footprint,
                row,
                layers[row.layer?.name || row.layer] ?? layers.top
            )
        }
        return footprint
    }

    /**
     * Builds a pad or a hole.
     * @param {object} row Pad or hole row.
     * @returns {object}
     */
    static #pad(row) {
        const outline = row.points || row.pad_outline
        const box = Array.isArray(outline)
            ? SelectedPartAltiumRowsExporter.#box(outline)
            : null
        const hole =
            row.hole_diameter ??
            Math.min(row.hole_width ?? 0, row.hole_height ?? 0)
        const diameter =
            row.outer_diameter ?? (row.radius ? row.radius * 2 : hole)
        const slot = row.type === 'pcb_smtpad' ? null : row
        const place = box || { x: Number(row.x) || 0, y: Number(row.y) || 0 }
        const mil = SelectedPartAltiumRowsExporter.#mil
        const cornerRadius =
            row.corner_radius ?? row.rect_border_radius ?? row.border_radius
        const rotation = Number(row.rect_ccw_rotation ?? row.ccw_rotation) || 0
        const slotRotation =
            Number(row.hole_ccw_rotation ?? row.ccw_rotation) || 0
        return {
            number: String(row.number ?? ''),
            x: mil(place.x),
            y: mil(place.y),
            width: mil(
                box?.width ??
                    row.rect_pad_width ??
                    row.outer_width ??
                    row.width ??
                    diameter
            ),
            height: mil(
                box?.height ??
                    row.rect_pad_height ??
                    row.outer_height ??
                    row.height ??
                    diameter
            ),
            holeDiameter: mil(row.type === 'pcb_smtpad' ? 0 : hole),
            ...(slot?.hole_width > 0 && slot?.hole_height > 0
                ? {
                      holeLength: mil(
                          Math.max(slot.hole_width, slot.hole_height)
                      ),
                      // Altium Designer counts this angle from the pad, and
                      // rows count both angles from the footprint.
                      holeRotation:
                          (slot.hole_height > slot.hole_width ? 90 : 0) +
                          slotRotation -
                          rotation
                  }
                : {}),
            ...(cornerRadius > 0 ? { cornerRadius: mil(cornerRadius) } : {}),
            rotation,
            layerId: SelectedPartAltiumRowsExporter.#padLayer(row),
            isPlated: row.type !== 'pcb_hole',
            shape:
                row.type === 'pcb_hole' || ROUND_PADS.has(row.shape)
                    ? 'round'
                    : 'rect'
        }
    }

    /**
     * Returns the layer of a pad or a hole.
     * @param {object} row Pad or hole row.
     * @returns {number} Number in Altium Designer. Inner layers follow the top.
     */
    static #padLayer(row) {
        if (row.type !== 'pcb_smtpad' || PcbPadLayers.isOnAllLayers(row)) {
            return COPPER_LAYERS.both
        }
        const inner = PcbPadLayers.innerNumber(row)
        return inner
            ? COPPER_LAYERS.top + inner
            : (COPPER_LAYERS[row.layer?.name || row.layer] ?? COPPER_LAYERS.top)
    }

    /**
     * Adds a drawing to the footprint.
     * @param {{ tracks: object[], arcs: object[], fills: object[], texts: object[] }} footprint Footprint, which gets the drawing.
     * @param {object} row Drawing row.
     * @param {number} layerId Layer of the drawing.
     * @returns {void}
     */
    static #draw(footprint, row, layerId) {
        const mil = SelectedPartAltiumRowsExporter.#mil
        const width = mil(row.stroke_width || 0)
        const trace = (points) => {
            for (const [index, point] of points.slice(1).entries()) {
                footprint.tracks.push({
                    x1: mil(points[index].x),
                    y1: mil(points[index].y),
                    x2: mil(point.x),
                    y2: mil(point.y),
                    width,
                    layerId
                })
            }
        }

        if (row.type.endsWith('_text')) {
            footprint.texts.push({
                text: String(row.text ?? ''),
                x: mil(row.anchor_position?.x || 0),
                y: mil(row.anchor_position?.y || 0),
                height: mil(row.font_size || 1),
                ...(row.stroke_width > 0
                    ? { strokeWidth: mil(row.stroke_width) }
                    : {}),
                rotation: row.ccw_rotation || 0,
                anchor: SelectedPartAltiumTextAnchor.of(row.anchor_alignment),
                layerId
            })
        } else if (row.type.endsWith('_circle')) {
            footprint.arcs.push({
                x: mil(row.center.x),
                y: mil(row.center.y),
                radius: mil(row.radius),
                startAngle: 0,
                endAngle: 360,
                width,
                layerId
            })
        } else if (row.type.endsWith('_rect')) {
            const left = row.center.x - row.width / 2
            const bottom = row.center.y - row.height / 2
            const right = left + row.width
            const top = bottom + row.height
            if (row.is_filled) {
                footprint.fills.push({
                    x1: mil(left),
                    y1: mil(bottom),
                    x2: mil(right),
                    y2: mil(top),
                    layerId
                })
                return
            }
            trace([
                { x: left, y: bottom },
                { x: right, y: bottom },
                { x: right, y: top },
                { x: left, y: top },
                { x: left, y: bottom }
            ])
        } else if (row.type.endsWith('_line')) {
            trace([
                { x: row.x1, y: row.y1 },
                { x: row.x2, y: row.y2 }
            ])
        } else {
            const points = row.route || row.outline || row.points || []
            const isOutline = !row.route && points.length > 2
            trace(isOutline ? [...points, points[0]] : points)
        }
    }

    /**
     * Returns the box around points.
     * @param {{ x: number, y: number }[]} points Corners of an outline.
     * @returns {{ x: number, y: number, width: number, height: number }} Center and size.
     */
    static #box(points) {
        const xs = points.map((point) => point.x)
        const ys = points.map((point) => point.y)
        const [left, right] = [Math.min(...xs), Math.max(...xs)]
        const [bottom, top] = [Math.min(...ys), Math.max(...ys)]
        return {
            x: (left + right) / 2,
            y: (bottom + top) / 2,
            width: right - left,
            height: top - bottom
        }
    }

    /**
     * Converts a length into mil.
     * @param {number} value Length in millimeters.
     * @returns {number}
     */
    static #mil(value) {
        return Number((value / MIL).toFixed(4)) + 0
    }
}
