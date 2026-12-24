import { SelectedPartAltiumExportAdapter } from 'altium-toolkit/extensions'
import { PcbPadLayers } from './PcbPadLayers.mjs'
import { SelectedPartAltiumCopperLayers } from './SelectedPartAltiumCopperLayers.mjs'
import { SelectedPartAltiumModels } from './SelectedPartAltiumModels.mjs'
import { SelectedPartAltiumPads } from './SelectedPartAltiumPads.mjs'
import { SelectedPartAltiumSymbol } from './SelectedPartAltiumSymbol.mjs'
import { SelectedPartAltiumInvertedText } from './SelectedPartAltiumInvertedText.mjs'
import { SelectedPartAltiumTextAnchor } from './SelectedPartAltiumTextAnchor.mjs'
import { SelectedPartBoard } from './SelectedPartBoard.mjs'
import { SelectedPartLibraryRows } from './SelectedPartLibraryRows.mjs'
import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'
import { SelectedPartRoundedRect } from './SelectedPartRoundedRect.mjs'

/** Millimeters in a mil, the unit of footprints in Altium Designer. */
const MIL = 0.0254

/** Copper layers by the side they are on. */
const COPPER_LAYERS = Object.freeze({ top: 1, bottom: 32 })

/** Layer whose objects keep others away on all copper layers. */
const KEEPOUT_LAYER = 56

/** What keepouts of Altium Designer can keep away. */
const KEEPOUT_TARGETS = ['tracks', 'vias', 'pads', 'copperpour']

/** Number of inner layers that the rows of all toolkits can name. */
const LAST_INNER_LAYER = 6

/** Layer of notes that name none, or one that Altium Designer does not have. */
const NOTE_LAYER = 68

/** Layers of drawings by the start of their row type: overlay, assembly, courtyard, paste, copper, notes. */
const DRAWING_LAYERS = Object.freeze({
    pcb_silkscreen_: { top: 33, bottom: 34 },
    pcb_fabrication_note_: { top: 69, bottom: 70 },
    pcb_courtyard_: { top: 71, bottom: 72 },
    pcb_solder_paste: { top: 35, bottom: 36 },
    pcb_copper_pour: COPPER_LAYERS,
    pcb_copper_text: COPPER_LAYERS,
    pcb_note_: { top: NOTE_LAYER, bottom: NOTE_LAYER }
})

/** Layers by the name that the rows of all toolkits give the layer of their file. */
const SOURCE_LAYERS = Object.freeze({
    'F.SilkS': 33,
    'B.SilkS': 34,
    'F.Paste': 35,
    'B.Paste': 36,
    'F.Mask': 37,
    'B.Mask': 38,
    'F.Cu': COPPER_LAYERS.top,
    'B.Cu': COPPER_LAYERS.bottom,
    'F.Fab': 69,
    'B.Fab': 70,
    'F.CrtYd': 71,
    'B.CrtYd': 72
})

/** Number before the first mechanical layer, and how many of them there are. */
const MECHANICAL = Object.freeze({ before: 56, count: 16 })

/**
 * Mechanical layers for the drawings and comments of KiCad. They are the last
 * ones before the layers of the assembly drawing.
 */
const NOTE_LAYERS = Object.freeze({
    'Dwgs.User': NOTE_LAYER,
    'Cmts.User': 67,
    'Eco1.User': 66,
    'Eco2.User': 65
})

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
                    ...SelectedPartAltiumRowsExporter.#footprint(
                        rows,
                        new SelectedPartAltiumCopperLayers(
                            SelectedPartBoard.of(
                                elements,
                                model.find(
                                    (row) => row.type === 'pcb_component'
                                )
                            )
                        ),
                        SelectedPartRowConventions.of(model).textPlace
                    )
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
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} textPlace How the texts of the document stand at their place.
     * @returns {{ pads: object[], tracks: object[], arcs: object[], fills: object[], regions: object[], texts: object[] }}
     */
    static #footprint(rows, copper, textPlace) {
        const footprint = {
            pads: [],
            tracks: [],
            arcs: [],
            fills: [],
            regions: [],
            texts: []
        }
        for (const row of rows) {
            if (
                ['pcb_smtpad', 'pcb_plated_hole', 'pcb_hole'].includes(row.type)
            ) {
                const { pad, regions } = SelectedPartAltiumPads.build(
                    row,
                    copper
                )
                // Rows also have the copper of a pad inside a plane. A pad in
                // Altium Designer would cut a gap there, and planes connect to
                // pads by themselves.
                if (SelectedPartAltiumCopperLayers.isPlane(pad.layerId)) {
                    continue
                }
                footprint.pads.push(pad)
                footprint.regions.push(...regions)
                continue
            }
            if (row.type === 'pcb_trace') {
                // A trace that stands for an arc or a circle states it.
                if (['arc', 'circle'].includes(row.shape)) {
                    SelectedPartAltiumRowsExporter.#draw(
                        footprint,
                        row,
                        copper.of(row.route?.[0] ?? row),
                        textPlace
                    )
                } else {
                    SelectedPartAltiumRowsExporter.#trace(
                        footprint,
                        row,
                        copper
                    )
                }
                continue
            }
            if (row.type === 'pcb_keepout') {
                SelectedPartAltiumRowsExporter.#keepout(footprint, row, copper)
                continue
            }
            const drawing =
                row.type === 'pcb_solder_paste'
                    ? SelectedPartAltiumRowsExporter.#paste(row, rows)
                    : row
            // Texts of a footprint cannot be hidden in Altium Designer. On a
            // copper layer they would even become copper.
            if (!drawing || row.is_hidden === true) continue
            const layers = Object.entries(DRAWING_LAYERS).find(([prefix]) =>
                row.type.startsWith(prefix)
            )?.[1]
            if (!layers) continue
            SelectedPartAltiumRowsExporter.#draw(
                footprint,
                drawing,
                SelectedPartAltiumRowsExporter.#sourceLayer(row, copper) ??
                    SelectedPartAltiumRowsExporter.#innerLayer(row, copper) ??
                    layers[row.layer?.name || row.layer] ??
                    layers.top,
                textPlace
            )
        }
        return footprint
    }

    /**
     * Adds the copper lines of a trace that belongs to the part.
     * @param {{ tracks: object[] }} footprint Footprint, which gets the lines.
     * @param {object} row Trace row.
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @returns {void}
     */
    static #trace(footprint, row, copper) {
        const mil = SelectedPartAltiumRowsExporter.#mil
        const route = Array.isArray(row.route) ? row.route : []
        for (const [index, end] of route.slice(1).entries()) {
            const start = route[index]
            const isWire = [start, end].every(
                (point) => (point.route_type ?? 'wire') === 'wire'
            )
            const width = start.width ?? end.width
            if (!isWire || !(width > 0)) continue
            footprint.tracks.push({
                x1: mil(start.x),
                y1: mil(start.y),
                x2: mil(end.x),
                y2: mil(end.y),
                width: mil(width),
                layerId: copper.of(start)
            })
        }
    }

    /**
     * Adds a keepout, which Altium Designer draws as an area with a mark.
     * @param {{ fills: object[], regions: object[], arcs: object[] }} footprint Footprint, which gets the area.
     * @param {object} row Keepout row.
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @returns {void}
     */
    static #keepout(footprint, row, copper) {
        const stated = row.keepout_targets || {}
        // One that only keeps whole footprints away has no counterpart.
        if (KEEPOUT_TARGETS.every((name) => stated[name] === false)) return
        const mark = {
            isKeepout: true,
            keepoutTargets: Object.fromEntries(
                KEEPOUT_TARGETS.map((name) => [name, stated[name] !== false])
            )
        }
        const mil = SelectedPartAltiumRowsExporter.#mil
        const points = row.points || row.outline
        for (const layerId of SelectedPartAltiumRowsExporter.#keepoutLayers(
            row,
            copper
        )) {
            if (!points && row.shape === 'circle') {
                // A stroke as wide as the radius covers the whole circle.
                footprint.arcs.push({
                    x: mil(row.center.x),
                    y: mil(row.center.y),
                    radius: mil(row.radius / 2),
                    startAngle: 0,
                    endAngle: 360,
                    width: mil(row.radius),
                    layerId,
                    ...mark
                })
                continue
            }
            const corners =
                points || SelectedPartAltiumRowsExporter.#corners(row)
            if (points || row.ccw_rotation) {
                footprint.regions.push({
                    points: corners.map(({ x, y }) => ({
                        x: mil(x),
                        y: mil(y)
                    })),
                    layerId,
                    ...mark
                })
            } else {
                footprint.fills.push({
                    x1: mil(corners[0].x),
                    y1: mil(corners[0].y),
                    x2: mil(corners[2].x),
                    y2: mil(corners[2].y),
                    layerId,
                    ...mark
                })
            }
        }
    }

    /**
     * Returns the layers of a keepout. Altium Designer has a layer of its own
     * for those that count for all copper layers.
     * @param {object} row Keepout row.
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @returns {number[]} Numbers in Altium Designer.
     */
    static #keepoutLayers(row, copper) {
        const names = new Set(
            (row.layers?.length ? row.layers : [row.layer || 'top']).map(
                (layer) => layer?.name || layer
            )
        )
        const deepest = Math.max(
            LAST_INNER_LAYER,
            ...[...names].map((layer) => PcbPadLayers.innerNumber({ layer }))
        )
        // Rows that name no deeper layer may mean all of them by the last one.
        const allCount = copper.innerCount
        const innerCount =
            deepest > LAST_INNER_LAYER
                ? allCount
                : Math.min(allCount, LAST_INNER_LAYER)
        const isOnAll =
            names.has('top') &&
            names.has('bottom') &&
            names.size >= innerCount + 2
        return isOnAll
            ? [KEEPOUT_LAYER]
            : [...names].map((layer) => copper.of({ layer }))
    }

    /**
     * Describes printed paste as a filled drawing. Altium Designer prints the
     * paste of a pad by itself.
     * @param {object} row Paste row.
     * @param {object[]} rows All rows of the footprint.
     * @returns {object | null} Drawing row, or null for the paste of a pad.
     */
    static #paste(row, rows) {
        const side = row.layer?.name || row.layer
        const isOfPad =
            row.pcb_smtpad_id ||
            rows.some(
                (pad) =>
                    pad.type === 'pcb_smtpad' &&
                    pad.x === row.x &&
                    pad.y === row.y &&
                    (pad.layer?.name || pad.layer) === side &&
                    (pad.source_layers?.some((layer) =>
                        String(layer).endsWith('.Paste')
                    ) ??
                        true)
            )
        if (isOfPad) return null
        const shape = String(row.shape ?? '')
        const isRound = /circle|pill|oval/u.test(shape)
        const isList = Array.isArray(row.points)
        return {
            ...row,
            type:
                'pcb_solder_paste_' +
                (isList ? 'polygon' : shape === 'circle' ? 'circle' : 'rect'),
            center: { x: row.x, y: row.y },
            corner_radius: isRound
                ? Math.min(row.width, row.height) / 2
                : row.corner_radius,
            fill: true,
            stroke_width: 0
        }
    }

    /**
     * Returns the layer that a drawing names as its source. Notes can be on any
     * layer, also on copper, and their type does not tell which one.
     * @param {object} row Drawing row.
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @returns {number | undefined} Number in Altium Designer, or nothing for layers that have none of their own there.
     */
    static #sourceLayer(row, copper) {
        // Letters on a plane are gaps in its copper, for which rows have no
        // layer. They state the plane beside the layer for comments.
        if (SelectedPartAltiumCopperLayers.isPlane(row.altium_layer)) {
            return row.altium_layer
        }
        const name = String(row.source_layer ?? '')
        const mechanical = Number(/^User\.(\d+)$/u.exec(name)?.[1])
        if (mechanical >= 1 && mechanical <= MECHANICAL.count) {
            return MECHANICAL.before + mechanical
        }
        const inner = Number(/^In(\d+)\.Cu$/u.exec(name)?.[1])
        return copper.inner(inner) ?? SOURCE_LAYERS[name] ?? NOTE_LAYERS[name]
    }

    /**
     * Returns the inner copper layer that a copper drawing is on.
     * @param {object} row Drawing row.
     * @param {SelectedPartAltiumCopperLayers} copper Copper layers of the board.
     * @returns {number | undefined} Number in Altium Designer, or nothing for other drawings.
     */
    static #innerLayer(row, copper) {
        return row.type.startsWith('pcb_copper_') &&
            PcbPadLayers.innerNumber(row)
            ? copper.of(row)
            : undefined
    }

    /**
     * Adds a drawing to the footprint.
     * @param {{ tracks: object[], arcs: object[], fills: object[], regions: object[], texts: object[] }} footprint Footprint, which gets the drawing.
     * @param {object} row Drawing row.
     * @param {number} layerId Layer of the drawing.
     * @param {import('./SelectedPartRowConventions.mjs').TextPlace} textPlace How the texts of the document stand at their place.
     * @returns {void}
     */
    static #draw(footprint, row, layerId, textPlace) {
        const mil = SelectedPartAltiumRowsExporter.#mil
        const width = mil(row.stroke_width || 0)
        const trace = (points, lineWidth = width) => {
            for (const [index, point] of points.slice(1).entries()) {
                footprint.tracks.push({
                    x1: mil(points[index].x),
                    y1: mil(points[index].y),
                    x2: mil(point.x),
                    y2: mil(point.y),
                    width: lineWidth,
                    layerId
                })
            }
        }
        const circle = (center, radius, isFilled) => {
            // Altium Designer has no filled circles. A stroke as wide as the
            // radius covers the whole circle, with its own stroke around it.
            const reach = mil(radius) + width / 2
            footprint.arcs.push({
                x: mil(center.x),
                y: mil(center.y),
                radius: isFilled ? reach / 2 : mil(radius),
                startAngle: 0,
                endAngle: 360,
                width: isFilled ? reach : width,
                layerId
            })
        }
        const outline = (points) =>
            points.map(({ x, y }) => ({ x: mil(x), y: mil(y) }))
        const fillArea = (points, holes = []) => {
            footprint.regions.push({
                points: outline(points),
                ...(holes.length ? { holes: holes.map(outline) } : {}),
                layerId
            })
        }

        if (row.type.endsWith('_text')) {
            for (const line of SelectedPartAltiumTextAnchor.lines(
                row,
                textPlace
            )) {
                const place = SelectedPartAltiumTextAnchor.onBoard(
                    line,
                    textPlace
                )
                footprint.texts.push({
                    text: String(line.text ?? ''),
                    x: mil(place.x),
                    y: mil(place.y),
                    height: mil(row.font_size || 1),
                    ...(row.stroke_width > 0
                        ? { strokeWidth: mil(row.stroke_width) }
                        : {}),
                    rotation: row.ccw_rotation || 0,
                    isMirrored: row.is_mirrored === true,
                    anchor: place.anchor,
                    ...(row.source_font_face
                        ? { fontName: String(row.source_font_face) }
                        : {}),
                    isBold: row.is_bold === true,
                    isItalic: row.is_italic === true,
                    ...SelectedPartAltiumInvertedText.of(row, mil),
                    layerId
                })
            }
        } else if (
            row.type.endsWith('_circle') ||
            row.shape === 'circle' ||
            // Copper pours know no circles, but a round one states its radius.
            (row.type === 'pcb_copper_pour' && row.radius > 0)
        ) {
            circle(
                row.center,
                row.radius,
                SelectedPartAltiumRowsExporter.#isFilled(row)
            )
        } else if (row.shape === 'arc' && row.start && row.mid && row.end) {
            const arc = SelectedPartAltiumRowsExporter.#arc(row)
            if (!arc) {
                trace([row.start, row.end])
                return
            }
            footprint.arcs.push({
                x: mil(arc.x),
                y: mil(arc.y),
                radius: mil(arc.radius),
                startAngle: arc.startAngle,
                endAngle: arc.endAngle,
                width,
                layerId
            })
        } else if (/_(?:rect|pill)$/u.test(row.type)) {
            const rounded = SelectedPartRoundedRect.of(row)
            const corners =
                rounded?.corners || SelectedPartAltiumRowsExporter.#corners(row)
            if (rounded?.kind === 'circle') {
                circle(
                    row.center,
                    rounded.radius,
                    SelectedPartAltiumRowsExporter.#isFilled(row)
                )
            } else if (!SelectedPartAltiumRowsExporter.#isFilled(row)) {
                trace([...corners, corners[0]])
            } else if (rounded?.kind === 'line') {
                trace(rounded.ends, mil(rounded.radius * 2))
            } else if (rounded || row.ccw_rotation) {
                fillArea(corners)
            } else {
                footprint.fills.push({
                    x1: mil(corners[0].x),
                    y1: mil(corners[0].y),
                    x2: mil(corners[2].x),
                    y2: mil(corners[2].y),
                    layerId
                })
            }
        } else if (row.type.endsWith('_line')) {
            trace([
                { x: row.x1, y: row.y1 },
                { x: row.x2, y: row.y2 }
            ])
        } else {
            const { outer_ring: outer, inner_rings: inner } =
                row.brep_shape || {}
            const points =
                row.route || row.outline || row.points || outer?.vertices || []
            if (
                SelectedPartAltiumRowsExporter.#isFilled(row) &&
                points.length > 2
            ) {
                fillArea(
                    points,
                    (inner || []).map(({ vertices }) => vertices)
                )
                if (!width) return
            }
            const isOutline = !row.route && points.length > 2
            trace(isOutline ? [...points, points[0]] : points)
        }
    }

    /**
     * Tells whether a drawing is a filled area. The toolkits state it as
     * `fill`, also on types for which CircuitJSON knows no filled areas. A pill
     * has no other kind.
     * @param {object} row Drawing row.
     * @returns {boolean}
     */
    static #isFilled(row) {
        const stated = row.fill ?? row.is_filled
        return stated === undefined
            ? row.type.endsWith('_pill')
            : stated === true
    }

    /**
     * Returns the corners of a rectangle, which may be turned.
     * @param {{ center: { x: number, y: number }, width: number, height: number, ccw_rotation?: number }} row Rectangle row with `y` counting up.
     * @returns {{ x: number, y: number }[]} Corners from the bottom left one, counter-clockwise.
     */
    static #corners({ center, width, height, ccw_rotation: turn }) {
        const radians = ((Number(turn) || 0) * Math.PI) / 180
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
        return [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
        ].map(([right, up]) => {
            const x = (right * width) / 2
            const y = (up * height) / 2
            return {
                x: center.x + x * cos - y * sin,
                y: center.y + x * sin + y * cos
            }
        })
    }

    /**
     * Finds the circle through three points of an arc. Altium Designer draws
     * arcs counter-clockwise.
     * @param {{ start: { x: number, y: number }, mid: { x: number, y: number }, end: { x: number, y: number } }} row Arc row with `y` counting up.
     * @returns {{ x: number, y: number, radius: number, startAngle: number, endAngle: number } | null} Arc in millimeters and degrees, or null for points on a line.
     */
    static #arc({ start, mid, end }) {
        const [midX, midY] = [mid.x - start.x, mid.y - start.y]
        const [endX, endY] = [end.x - start.x, end.y - start.y]
        const cross = midX * endY - midY * endX
        const reach = Math.hypot(endX, endY)
        // Closer to a line than the nanometer that places are rounded to.
        if (Math.abs(cross) <= reach * 1e-6) return null
        const midSquare = midX ** 2 + midY ** 2
        const endSquare = endX ** 2 + endY ** 2
        const x = (midSquare * endY - endSquare * midY) / (2 * cross)
        const y = (endSquare * midX - midSquare * endX) / (2 * cross)
        const center = { x: start.x + x, y: start.y + y }
        const angle = (point) => {
            const degrees =
                (Math.atan2(point.y - center.y, point.x - center.x) * 180) /
                Math.PI
            return (degrees + 360) % 360
        }
        const [first, last] = cross > 0 ? [start, end] : [end, start]
        return {
            ...center,
            radius: Math.hypot(x, y),
            startAngle: angle(first),
            endAngle: angle(last)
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
