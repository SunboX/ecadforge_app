import { CircuitJsonUnits } from 'circuitjson-toolkit'
import { CircuitJsonSchematicSvgArcPath } from 'circuitjson-toolkit/extensions'

// Step from the body to the outer end of a pin. The y axis runs down.
const PIN_STEPS = Object.freeze({
    left: Object.freeze([-1, 0]),
    right: Object.freeze([1, 0]),
    up: Object.freeze([0, -1]),
    down: Object.freeze([0, 1])
})
// Estimated width of a character and height of a line per unit of text height.
const CHARACTER_WIDTH = 0.62
const LINE_HEIGHT = 1.2

/**
 * Resolves the extent that one canonical schematic row takes up on its sheet.
 */
export class SchematicElementBounds {
    /**
     * Resolves the visible extent of one row, half of its stroke included.
     * @param {object} element Canonical schematic row.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null} Extent, or null for a row without geometry.
     */
    static resolve(element) {
        const points = SchematicElementBounds.#points(element).filter(Boolean)
        if (!points.length) return null

        const stroke = CircuitJsonUnits.optionalLength(element.stroke_width)
        const margin = Math.max(stroke ?? 0, 0) / 2

        return points
            .map(({ x, y }) => ({
                minX: x - margin,
                minY: y - margin,
                maxX: x + margin,
                maxY: y + margin
            }))
            .reduce(SchematicElementBounds.merge)
    }

    /**
     * Resolves the box that one row states by its center and a positive size.
     * @param {object} element Canonical schematic row.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null} Box without its stroke.
     */
    static resolveBox(element) {
        const center = SchematicElementBounds.resolveCenter(element)
        const size = CircuitJsonUnits.optionalSize(element.size || element)
        if (!center || !size || size.width <= 0 || size.height <= 0) {
            return null
        }

        return {
            minX: center.x - size.width / 2,
            minY: center.y - size.height / 2,
            maxX: center.x + size.width / 2,
            maxY: center.y + size.height / 2
        }
    }

    /**
     * Resolves the point that places one row on its sheet.
     * @param {object} element Canonical schematic row.
     * @returns {{ x: number, y: number } | null} Finite point.
     */
    static resolveCenter(element) {
        return CircuitJsonUnits.optionalPoint(
            element.center || element.position || element
        )
    }

    /**
     * Joins two extents.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} first First extent.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} second Second extent.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null} Common extent.
     */
    static merge(first, second) {
        if (!first || !second) return first || second

        return {
            minX: Math.min(first.minX, second.minX),
            minY: Math.min(first.minY, second.minY),
            maxX: Math.max(first.maxX, second.maxX),
            maxY: Math.max(first.maxY, second.maxY)
        }
    }

    /**
     * Lists the points between which one row is drawn.
     * @param {object} element Canonical schematic row.
     * @returns {({ x: number, y: number } | null)[]} Outermost points.
     */
    static #points(element) {
        switch (element.type) {
            case 'schematic_line':
                return [
                    { x: element.x1, y: element.y1 },
                    { x: element.x2, y: element.y2 }
                ].map(CircuitJsonUnits.optionalPoint)
            case 'schematic_path':
                return (element.points || []).map(
                    CircuitJsonUnits.optionalPoint
                )
            case 'schematic_circle':
                return SchematicElementBounds.#circlePoints(element)
            case 'schematic_arc':
                return SchematicElementBounds.#arcPoints(element)
            case 'schematic_port':
                return SchematicElementBounds.#pinPoints(element)
            case 'schematic_text':
                return SchematicElementBounds.#textPoints(element)
            case 'schematic_image':
                return SchematicElementBounds.#turn(
                    SchematicElementBounds.#corners(
                        SchematicElementBounds.resolveBox(element)
                    ),
                    SchematicElementBounds.resolveCenter(element),
                    element.rotation
                )
            default:
                return SchematicElementBounds.#corners(
                    SchematicElementBounds.resolveBox(element)
                )
        }
    }

    /**
     * Lists the corners of one box.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} box Box.
     * @returns {{ x: number, y: number }[]} Corners, or none without a box.
     */
    static #corners(box) {
        return box
            ? [
                  { x: box.minX, y: box.minY },
                  { x: box.maxX, y: box.minY },
                  { x: box.maxX, y: box.maxY },
                  { x: box.minX, y: box.maxY }
              ]
            : []
    }

    /**
     * Turns points the way the drawing turns texts and images.
     * @param {{ x: number, y: number }[]} points Points.
     * @param {{ x: number, y: number }} center Fixed point.
     * @param {unknown} rotation Angle in degrees.
     * @returns {{ x: number, y: number }[]} Turned points.
     */
    static #turn(points, center, rotation) {
        const angle = (CircuitJsonUnits.angle(rotation, 0) * Math.PI) / 180
        const cosine = Math.cos(angle)
        const sine = Math.sin(angle)

        return points.map(({ x, y }) => ({
            x: center.x + (x - center.x) * cosine - (y - center.y) * sine,
            y: center.y + (x - center.x) * sine + (y - center.y) * cosine
        }))
    }

    /**
     * Lists the corners of the box around one circle.
     * @param {object} circle Circle row.
     * @returns {{ x: number, y: number }[]} Corners.
     */
    static #circlePoints(circle) {
        const diameter = CircuitJsonUnits.length(circle.radius, 0) * 2

        return SchematicElementBounds.#corners(
            SchematicElementBounds.resolveBox({
                center: SchematicElementBounds.resolveCenter(circle),
                size: { width: diameter, height: diameter }
            })
        )
    }

    /**
     * Lists the ends of one arc and where it passes the axes of its circle.
     * @param {object} arc Arc row.
     * @returns {{ x: number, y: number }[]} Outermost points.
     */
    static #arcPoints(arc) {
        const marks = [arc.start, arc.mid, arc.end].map(
            CircuitJsonUnits.optionalPoint
        )
        if (marks.every(Boolean)) {
            return SchematicElementBounds.#corners(
                CircuitJsonSchematicSvgArcPath.boundsFromThreePoints(...marks)
            )
        }

        const center = SchematicElementBounds.resolveCenter(arc)
        const radius = CircuitJsonUnits.optionalLength(arc.radius)
        if (!center || radius === null) return []

        const start = CircuitJsonUnits.angle(arc.start_angle_degrees, 0)
        const end = CircuitJsonUnits.angle(arc.end_angle_degrees, 360)
        // Angles grow clockwise on the sheet. An arc that states no direction
        // runs against them, as the standard does.
        const step = arc.direction === 'clockwise' ? 1 : -1
        const span = SchematicElementBounds.#fullTurns(step * (end - start))
        const passed = [0, 90, 180, 270].filter(
            (angle) =>
                (!span && start !== end) ||
                SchematicElementBounds.#fullTurns(step * (angle - start)) <=
                    span
        )

        return [start, end, ...passed].map((angle) => ({
            x: center.x + radius * Math.cos((angle * Math.PI) / 180),
            y: center.y + radius * Math.sin((angle * Math.PI) / 180)
        }))
    }

    /**
     * Brings an angle into the range of one turn.
     * @param {number} angle Angle in degrees.
     * @returns {number} Angle from 0 to below 360.
     */
    static #fullTurns(angle) {
        return ((angle % 360) + 360) % 360
    }

    /**
     * Lists the ends of one pin. A port that states the length of its line
     * stands at the body, so the outer end lies that far outside.
     * @param {object} port Port row.
     * @returns {({ x: number, y: number } | null)[]} Stated and outer end.
     */
    static #pinPoints(port) {
        const center = CircuitJsonUnits.optionalPoint(port.center)
        const length = CircuitJsonUnits.length(port.pin_length, 0)
        const [stepX, stepY] = PIN_STEPS[port.facing_direction] || [0, 0]

        return [
            center,
            center && {
                x: center.x + stepX * length,
                y: center.y + stepY * length
            }
        ]
    }

    /**
     * Estimates the corners of one text from the number of its characters.
     * @param {object} text Text row.
     * @returns {{ x: number, y: number }[]} Corners.
     */
    static #textPoints(text) {
        const point = CircuitJsonUnits.optionalPoint(
            text.anchor_position || text.position || text.center || text
        )
        const size = CircuitJsonUnits.length(text.font_size, 0)
        const lines = String(text.text || '').split(/\r?\n/u)
        const width =
            Math.max(...lines.map((line) => [...line].length)) *
            size *
            CHARACTER_WIDTH
        const height = lines.length * size * LINE_HEIGHT
        if (!point || !width) return []

        const anchor = String(text.anchor || 'left')
        const left = anchor.endsWith('left')
            ? 0
            : anchor.endsWith('right')
              ? -width
              : -width / 2
        // Without a stated edge a text stands on its point in one drawing and
        // is centered on it in another, so both count.
        const top = anchor.startsWith('top')
            ? 0
            : anchor.startsWith('bottom')
              ? -height
              : -size
        const bottom =
            anchor.startsWith('top') || anchor.startsWith('bottom')
                ? top + height
                : height - size / 2

        return SchematicElementBounds.#turn(
            SchematicElementBounds.#corners({
                minX: point.x + left,
                minY: point.y + top,
                maxX: point.x + left + width,
                maxY: point.y + bottom
            }),
            point,
            text.rotation
        )
    }
}
