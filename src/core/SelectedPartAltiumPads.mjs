import { PcbPadLayers } from './PcbPadLayers.mjs'
import { SelectedPartAltiumPadBox } from './SelectedPartAltiumPadBox.mjs'
import { SelectedPartOutlinePoint } from './SelectedPartOutlinePoint.mjs'

/** Millimeters in a mil, the unit of footprints in Altium Designer. */
const MIL = 0.0254

/** Layers of pads by the side they are on. */
const COPPER_LAYERS = Object.freeze({ top: 1, bottom: 32, both: 74 })

/** Shapes of pads with round ends. */
const ROUND_PADS = new Set(['circle', 'oval', 'pill', 'rotated_pill'])

/**
 * Hole of a pad. A slot is a line along which a round drill moves.
 * @typedef {{ x: number, y: number, diameter: number, length: number, rotation: number }} Hole
 */

/**
 * Builds the pads of Altium footprints.
 *
 * Altium Designer places a pad by its hole and states how far the copper lies
 * beside it. CircuitJSON places the copper and states how far the hole lies
 * beside it. Copper with an outline of its own becomes an area, as in the
 * libraries of Altium, over a pad that gives it the number and the hole.
 */
export class SelectedPartAltiumPads {
    /**
     * Builds a pad or a hole, and the areas that complete its copper.
     * @param {object} row Pad or hole row, laid out as a library stores it.
     * @param {number} [innerCount] Number of inner copper layers of the board.
     * @returns {{ pad: object, regions: object[] }} Records in mil.
     */
    static build(row, innerCount = 0) {
        const outline = SelectedPartAltiumPads.#outline(row)
        const box = outline ? SelectedPartAltiumPadBox.around(outline) : null
        if (!outline || SelectedPartAltiumPadBox.isFilled(box, outline)) {
            return {
                pad: SelectedPartAltiumPads.#plainPad(row, box),
                regions: []
            }
        }
        return SelectedPartAltiumPads.#outlinedPad(row, outline, innerCount)
    }

    /**
     * Returns the copper layer that a row or a point of a trace names.
     * @param {object} row Row or point.
     * @returns {number} Number in Altium Designer. Inner layers follow the top.
     */
    static copperLayer(row) {
        const inner = PcbPadLayers.innerNumber(row)
        return inner
            ? COPPER_LAYERS.top + inner
            : (COPPER_LAYERS[row.layer?.name || row.layer] ?? COPPER_LAYERS.top)
    }

    /**
     * Reads the outline of the copper.
     * @param {object} row Pad row.
     * @returns {{ x: number, y: number }[] | null} Points of the footprint, or null for pads of a plain shape.
     */
    static #outline(row) {
        const points =
            row.points ||
            row.pad_outline?.map(({ x, y }) => ({
                x: row.x + x,
                y: row.y + y
            }))
        return Array.isArray(points) && points.length > 2 ? points : null
    }

    /**
     * Builds a pad whose copper has one of the shapes of Altium Designer.
     * @param {object} row Pad or hole row.
     * @param {import('./SelectedPartAltiumPadBox.mjs').PadBox | null} box Box that an outline fills.
     * @returns {object}
     */
    static #plainPad(row, box) {
        const hole = SelectedPartAltiumPads.#hole(row)
        const diameter =
            row.outer_diameter ??
            (row.radius ? row.radius * 2 : (hole?.diameter ?? 0))
        const copper = box || { x: Number(row.x) || 0, y: Number(row.y) || 0 }
        const place = hole || copper
        const cornerRadius =
            box?.cornerRadius ??
            row.corner_radius ??
            row.rect_border_radius ??
            row.border_radius
        const rotation =
            box?.rotation ??
            (Number(row.rect_ccw_rotation ?? row.ccw_rotation) || 0)
        const width =
            box?.width ??
            row.rect_pad_width ??
            row.outer_width ??
            row.width ??
            diameter
        const height =
            box?.height ??
            row.rect_pad_height ??
            row.outer_height ??
            row.height ??
            diameter
        const mil = SelectedPartAltiumPads.#mil
        return {
            ...SelectedPartAltiumPads.#pad(row, place, hole, rotation),
            width: mil(width),
            height: mil(height),
            ...SelectedPartAltiumPads.#copperOffset(
                row,
                copper,
                place,
                rotation
            ),
            ...(cornerRadius > 0 ? { cornerRadius: mil(cornerRadius) } : {}),
            shape:
                row.type === 'pcb_hole' || ROUND_PADS.has(row.shape)
                    ? 'round'
                    : 'rect'
        }
    }

    /**
     * Builds a pad whose copper has an outline of its own. The pad itself stays
     * inside the outline, with the same distance to its hole on all sides.
     * @param {object} row Pad row.
     * @param {{ x: number, y: number }[]} outline Outline of the copper.
     * @param {number} innerCount Number of inner copper layers of the board.
     * @returns {{ pad: object, regions: object[] }}
     */
    static #outlinedPad(row, outline, innerCount) {
        const mil = SelectedPartAltiumPads.#mil
        const hole = SelectedPartAltiumPads.#hole(row)
        const place = hole || SelectedPartOutlinePoint.near(row, outline)
        const rotation = hole?.rotation ?? 0
        const slot = hole ? (hole.length - hole.diameter) / 2 : 0
        const radius = Math.max(
            (hole?.diameter ?? 0) / 2,
            SelectedPartOutlinePoint.room(outline, place, slot, rotation)
        )
        const pad = {
            ...SelectedPartAltiumPads.#pad(row, place, hole, rotation),
            width: mil((slot + radius) * 2),
            height: mil(radius * 2),
            shape: 'round'
        }
        const layers =
            pad.layerId === COPPER_LAYERS.both
                ? [
                      COPPER_LAYERS.top,
                      ...Array.from(
                          { length: innerCount },
                          (_, index) => COPPER_LAYERS.top + 1 + index
                      ),
                      COPPER_LAYERS.bottom
                  ]
                : [pad.layerId]
        const openings = {
            solderMask: row.is_covered_with_solder_mask !== true,
            pasteMask: !hole && SelectedPartAltiumPads.#hasPaste(row)
        }
        if (!openings.solderMask) pad.solderMask = false
        if (!hole && !openings.pasteMask) pad.pasteMask = false
        const points = outline.map(({ x, y }) => ({ x: mil(x), y: mil(y) }))
        return {
            pad,
            regions: layers.map((layerId) => ({
                points,
                layerId,
                // Inner layers have no masks.
                ...(layerId === COPPER_LAYERS.top ||
                layerId === COPPER_LAYERS.bottom
                    ? openings
                    : {})
            }))
        }
    }

    /**
     * Builds what all pads state: number, place, layer, and hole.
     * @param {object} row Pad or hole row.
     * @param {{ x: number, y: number }} place Place of the pad.
     * @param {Hole | null} hole Hole of the pad.
     * @param {number} rotation Angle of the pad in degrees.
     * @returns {object}
     */
    static #pad(row, place, hole, rotation) {
        const mil = SelectedPartAltiumPads.#mil
        return {
            number: String(row.number ?? ''),
            x: mil(place.x),
            y: mil(place.y),
            holeDiameter: mil(hole?.diameter ?? 0),
            ...(hole?.isSlot
                ? {
                      holeLength: mil(hole.length),
                      // Altium Designer counts this angle from the pad, and
                      // rows count both angles from the footprint.
                      holeRotation: hole.rotation - rotation
                  }
                : {}),
            rotation,
            layerId: SelectedPartAltiumPads.#layer(row),
            isPlated: row.type !== 'pcb_hole'
        }
    }

    /**
     * Reads the hole of a pad.
     * @param {object} row Pad or hole row.
     * @returns {(Hole & { isSlot: boolean }) | null} Hole at its place in the footprint, or null for a surface pad.
     */
    static #hole(row) {
        if (row.type === 'pcb_smtpad') return null
        const [width, height] = [row.hole_width ?? 0, row.hole_height ?? 0]
        const isSlot = width > 0 && height > 0
        const diameter = row.hole_diameter ?? Math.min(width, height)
        return {
            x: (Number(row.x) || 0) + (Number(row.hole_offset_x) || 0),
            y: (Number(row.y) || 0) + (Number(row.hole_offset_y) || 0),
            isSlot,
            diameter,
            length: isSlot ? Math.max(width, height) : diameter,
            rotation: isSlot
                ? (height > width ? 90 : 0) +
                  (Number(row.hole_ccw_rotation ?? row.ccw_rotation) || 0)
                : 0
        }
    }

    /**
     * Describes copper beside its hole in the frame of the turned pad.
     * @param {object} row Pad or hole row.
     * @param {{ x: number, y: number }} copper Center of the copper.
     * @param {{ x: number, y: number }} place Place of the pad.
     * @param {number} rotation Angle of the pad in degrees.
     * @returns {{ copperOffset?: { x: number, y: number } }}
     */
    static #copperOffset(row, copper, place, rotation) {
        // A hole without copper only has a place.
        if (row.type === 'pcb_hole') return {}
        const mil = SelectedPartAltiumPads.#mil
        const [x, y] = [copper.x - place.x, copper.y - place.y]
        const radians = (rotation * Math.PI) / 180
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
        const offset = {
            x: mil(x * cos + y * sin),
            y: mil(y * cos - x * sin)
        }
        return offset.x || offset.y ? { copperOffset: offset } : {}
    }

    /**
     * Returns the layer of a pad or a hole.
     * @param {object} row Pad or hole row.
     * @returns {number} Number in Altium Designer. Inner layers follow the top.
     */
    static #layer(row) {
        return row.type !== 'pcb_smtpad' || PcbPadLayers.isOnAllLayers(row)
            ? COPPER_LAYERS.both
            : SelectedPartAltiumPads.copperLayer(row)
    }

    /**
     * Tells whether a surface pad gets paste. Rows only name the layers of
     * their file if these are not the usual ones.
     * @param {object} row Pad row.
     * @returns {boolean}
     */
    static #hasPaste(row) {
        return (
            row.source_layers?.some((layer) =>
                String(layer).endsWith('.Paste')
            ) ?? !PcbPadLayers.isOnAllLayers(row)
        )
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
