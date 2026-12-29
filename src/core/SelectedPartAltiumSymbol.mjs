import { SelectedPartAltiumTextAnchor } from './SelectedPartAltiumTextAnchor.mjs'
import { SelectedPartAltiumSymbolStyle } from './SelectedPartAltiumSymbolStyle.mjs'
import { SelectedPartCircuitJson } from './SelectedPartCircuitJson.mjs'
import { SelectedPartRoundedRect } from './SelectedPartRoundedRect.mjs'
import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'
import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Millimeters in one step of a symbol in Altium Designer, which is 10 mil. */
const STEP = 0.254

/** Length of a pin whose row states none, in units of the sheet. */
const DEFAULT_PIN_LENGTH = 0.4

/** Sizes of the box that stands in for a missing symbol, in steps. */
const STAND_IN = Object.freeze({ pitch: 10, halfWidth: 30, pinLength: 20 })

/** Ways that a pin leaves its symbol, with `y` counting up. */
const DIRECTIONS = Object.freeze({
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    up: { x: 0, y: 1 },
    down: { x: 0, y: -1 }
})

/** Directions by the side of the symbol that a pin is on. */
const SIDES = Object.freeze({
    left: 'left',
    right: 'right',
    top: 'up',
    bottom: 'down'
})

/**
 * @typedef {object} SymbolFrame
 * @property {import('./SelectedPartRowConventions.mjs').RowConventions} conventions How the rows of the sheet count.
 * @property {(value: unknown) => number} length Returns a length in steps.
 * @property {(x: number, y: number) => { x: number, y: number }} place Returns a place of the sheet in the symbol.
 */

/**
 * Brings the drawn symbol of a part into the form that the Altium export takes:
 * steps of 10 mil around the origin of the symbol, with `y` counting up.
 */
export class SelectedPartAltiumSymbol {
    /**
     * Builds the symbol of a part, or a box with all pins if no sheet shows it.
     * @param {{ drawings: { elements: object[], source: object }[] }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @param {string} partName Export artifact name.
     * @returns {{ name: string, value: string, pins: object[], rectangles: object[], lines: object[], arcs: object[], ellipses: object[], polygons: object[], texts: object[] }}
     */
    static build(part, model, partName) {
        const source = model.find((row) => row.type === 'source_component')
        const drawing = SelectedPartCircuitJson.hasSymbol(model)
            ? SelectedPartAltiumSymbol.#drawing(part, model)
            : SelectedPartAltiumSymbol.#standIn(model)
        return {
            name: SelectedPartCircuitJson.symbolName(part, partName),
            value: String(source?.display_value || ''),
            rectangles: [],
            lines: [],
            arcs: [],
            ellipses: [],
            polygons: [],
            texts: [],
            ...drawing
        }
    }

    /**
     * Converts the rows of the sheets.
     * @param {{ drawings: { elements: object[] }[] }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @returns {{ pins: object[], rectangles: object[], lines: object[], arcs: object[], ellipses: object[], polygons: object[], texts: object[] }}
     */
    static #drawing(part, model) {
        const frame = SelectedPartAltiumSymbol.#frame(part, model)
        const rows = (type) => model.filter((row) => row.type === type)
        const sourcePorts = new Map(
            rows('source_port').map((row) => [row.source_port_id, row])
        )
        const boxes = [
            ...rows('schematic_rect'),
            ...SelectedPartAltiumSymbol.#statedBoxes(model)
        ]
        const isUpright = (row) =>
            Math.abs((Number(row.rotation) || 0) % 90) < 0.001
        const outlines = [
            ...rows('schematic_path').map((row) => ({
                row,
                points: SelectedPartAltiumSymbol.#corners(row)
            })),
            ...boxes
                .filter((row) => !isUpright(row))
                .map((row) => ({
                    row: { ...row, is_filled: row.is_filled !== false },
                    points: SelectedPartAltiumSymbol.#turnedBox(row)
                }))
        ].map((outline) => ({
            ...outline,
            style: SelectedPartAltiumSymbolStyle.of(outline.row)
        }))
        const isArea = ({ points, style }) => style.filled && points.length > 3

        return {
            pins: rows('schematic_port').map((row) =>
                SelectedPartAltiumSymbol.#pin(
                    row,
                    sourcePorts.get(row.source_port_id),
                    frame
                )
            ),
            rectangles: boxes
                .filter(isUpright)
                .map((row) => SelectedPartAltiumSymbol.#rectangle(row, frame)),
            lines: [
                ...rows('schematic_line').map((row) =>
                    SelectedPartAltiumSymbol.#line(
                        { x: row.x1, y: row.y1 },
                        { x: row.x2, y: row.y2 },
                        row,
                        frame
                    )
                ),
                ...outlines
                    .filter((outline) => !isArea(outline))
                    .flatMap(({ row, points }) =>
                        points
                            .slice(1)
                            .map((point, index) =>
                                SelectedPartAltiumSymbol.#line(
                                    points[index],
                                    point,
                                    row,
                                    frame
                                )
                            )
                    )
            ],
            arcs: rows('schematic_arc').map((row) =>
                SelectedPartAltiumSymbol.#arc(row, frame)
            ),
            ellipses: rows('schematic_circle').map((row) => ({
                ...frame.place(row.center.x, row.center.y),
                radius: frame.length(row.radius),
                width: frame.length(row.stroke_width),
                ...SelectedPartAltiumSymbolStyle.of(row)
            })),
            polygons: outlines.filter(isArea).map(({ row, points, style }) => ({
                // The area closes itself behind its last corner.
                points: points
                    .slice(0, -1)
                    .map(({ x, y }) => frame.place(x, y)),
                width: frame.length(row.stroke_width),
                ...style
            })),
            texts: rows('schematic_text').map((row) => ({
                ...frame.place(row.position.x, row.position.y),
                text: String(row.text ?? ''),
                rotation: Number(row.rotation) || 0,
                anchor: SelectedPartAltiumTextAnchor.of(row.anchor)
            }))
        }
    }

    /**
     * Draws a box with the pins on both sides.
     * @param {object[]} model Joined rows of the part.
     * @returns {{ pins: object[], rectangles: object[] }}
     */
    static #standIn(model) {
        const ports = model.filter((row) => row.type === 'source_port')
        const { pitch, halfWidth, pinLength } = STAND_IN
        const perSide = Math.ceil(ports.length / 2)
        const top = Math.floor(perSide / 2) * pitch
        return {
            pins: ports.map((port, index) => {
                const isLeft = index < perSide
                return {
                    ...SelectedPartAltiumSymbol.#label(port),
                    x: isLeft ? -halfWidth : halfWidth,
                    y: top - (index % perSide) * pitch,
                    length: pinLength,
                    orientation: isLeft ? 'left' : 'right'
                }
            }),
            rectangles: [
                {
                    x: -halfWidth,
                    y: top - perSide * pitch,
                    width: 2 * halfWidth,
                    height: (perSide + 1) * pitch
                }
            ]
        }
    }

    /**
     * Tells how to bring places of the sheet into the symbol.
     * @param {{ drawings: { elements: object[] }[] }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @returns {SymbolFrame}
     */
    static #frame(part, model) {
        const conventions = SelectedPartRowConventions.of(
            part.drawings[0]?.elements || []
        )
        const component = model.find(
            (row) => row.type === 'schematic_component'
        )
        const origin = component?.origin || component?.center || { x: 0, y: 0 }
        const scale = conventions.sheetUnit / STEP
        const up = conventions.isYDown ? -scale : scale
        return {
            conventions,
            length: (value) =>
                SelectedPartAltiumSymbol.#round((Number(value) || 0) * scale),
            place: (x, y) => ({
                x: SelectedPartAltiumSymbol.#round((x - origin.x) * scale),
                y: SelectedPartAltiumSymbol.#round((y - origin.y) * up)
            })
        }
    }

    /**
     * Collects the boxes of components that state only their size.
     * @param {object[]} model Joined rows of the part.
     * @returns {object[]}
     */
    static #statedBoxes(model) {
        const drawn = new Set(
            model
                .filter((row) =>
                    /^schematic_(?:line|rect|circle|arc|path)$/u.test(row.type)
                )
                .map((row) => row.schematic_component_id)
        )
        return model
            .filter(
                (row) =>
                    row.type === 'schematic_component' &&
                    row.size?.width > 0 &&
                    row.size?.height > 0 &&
                    !drawn.has(row.schematic_component_id)
            )
            .map((row) => ({ center: row.center, ...row.size }))
    }

    /**
     * Builds a pin. Altium Designer keeps the end at the body of the symbol.
     * @param {object} row Port row of the sheet.
     * @param {object | undefined} sourcePort Pin that the row draws.
     * @param {SymbolFrame} frame Frame of the symbol.
     * @returns {{ number: string, name: string, x: number, y: number, length: number, orientation: string }}
     */
    static #pin(row, sourcePort, frame) {
        const facing = row.facing_direction || SIDES[row.side_of_component]
        const orientation = facing in DIRECTIONS ? facing : 'right'
        const direction = DIRECTIONS[orientation]
        const stated = row.pin_length ?? row.distance_from_component_edge
        // The sheets of the toolkits state the end at the body and no length
        // for a pin without one. Other rows state the end for the wire.
        const isAtBody =
            frame.conventions.isYDown &&
            row.distance_from_component_edge === undefined
        const length = frame.length(
            stated ?? (isAtBody ? 0 : DEFAULT_PIN_LENGTH)
        )
        const place = frame.place(row.center.x, row.center.y)
        const inward = isAtBody ? 0 : length
        return {
            ...SelectedPartAltiumSymbol.#label(sourcePort),
            x: SelectedPartAltiumSymbol.#round(place.x - direction.x * inward),
            y: SelectedPartAltiumSymbol.#round(place.y - direction.y * inward),
            length,
            orientation
        }
    }

    /**
     * Returns the number and the name of a pin.
     * @param {object | undefined} sourcePort Pin of the part.
     * @returns {{ number: string, name: string }}
     */
    static #label(sourcePort) {
        const name = String(sourcePort?.name ?? '').trim()
        const number = SelectedPartRows.pinNumber(sourcePort)
        // KiCad writes a tilde for a pin without a name, and rows of Altium
        // sheets repeat the number. The symbol would show that one twice.
        return { number, name: ['~', number].includes(name) ? '' : name }
    }

    /**
     * Builds a rectangle that stands upright or lies on its side.
     * @param {object} row Rectangle row.
     * @param {SymbolFrame} frame Frame of the symbol.
     * @returns {{ x: number, y: number, width: number, height: number, filled: boolean, cornerRadius?: number }}
     */
    static #rectangle(row, frame) {
        const isTurned =
            Math.abs(Math.round((Number(row.rotation) || 0) / 90)) % 2 === 1
        const center = frame.place(row.center.x, row.center.y)
        const width = frame.length(isTurned ? row.height : row.width)
        const height = frame.length(isTurned ? row.width : row.height)
        const cornerRadius = frame.length(row.corner_radius)
        return {
            x: SelectedPartAltiumSymbol.#round(center.x - width / 2),
            y: SelectedPartAltiumSymbol.#round(center.y - height / 2),
            width,
            height,
            ...(cornerRadius > 0 ? { cornerRadius } : {}),
            ...SelectedPartAltiumSymbolStyle.of(row, {
                isFilled: row.is_filled !== false
            })
        }
    }

    /**
     * Collects the corners of a rectangle at any angle, the first one twice.
     * Altium Designer has no slanted rectangles, so round corners become short
     * lines.
     * @param {object} row Rectangle row.
     * @returns {{ x: number, y: number }[]}
     */
    static #turnedBox(row) {
        const rounded = SelectedPartRoundedRect.of({
            ...row,
            type: 'schematic_rect',
            ccw_rotation: row.rotation
        })
        if (rounded) return [...rounded.corners, rounded.corners[0]]

        const radians = (Number(row.rotation) * Math.PI) / 180
        const cos = Math.cos(radians)
        const sin = Math.sin(radians)
        return [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
            [-1, -1]
        ].map(([right, up]) => {
            const x = (right * row.width) / 2
            const y = (up * row.height) / 2
            return {
                x: row.center.x + x * cos - y * sin,
                y: row.center.y + x * sin + y * cos
            }
        })
    }

    /**
     * Collects the corners of a path. A filled path ends where it begins.
     * @param {object} row Path row.
     * @returns {{ x: number, y: number }[]}
     */
    static #corners(row) {
        const points = Array.isArray(row.points) ? row.points : []
        const first = points[0]
        const last = points.at(-1)
        const isOpen =
            points.length > 2 && (first.x !== last.x || first.y !== last.y)
        return row.is_filled && isOpen ? [...points, first] : points
    }

    /**
     * Builds a line.
     * @param {{ x: number, y: number }} start First end on the sheet.
     * @param {{ x: number, y: number }} end Other end on the sheet.
     * @param {object} row Row that states the stroke.
     * @param {SymbolFrame} frame Frame of the symbol.
     * @returns {{ x1: number, y1: number, x2: number, y2: number, width: number }}
     */
    static #line(start, end, row, frame) {
        const from = frame.place(start.x, start.y)
        const to = frame.place(end.x, end.y)
        return {
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            width: frame.length(row.stroke_width),
            ...SelectedPartAltiumSymbol.#ink(row)
        }
    }

    /**
     * Builds an arc. Altium Designer draws it counter-clockwise.
     * @param {object} row Arc row.
     * @param {SymbolFrame} frame Frame of the symbol.
     * @returns {{ x: number, y: number, radius: number, startAngle: number, endAngle: number, width: number }}
     */
    static #arc(row, frame) {
        const stated = [row.start_angle_degrees, row.end_angle_degrees].map(
            (value) => Number(value) || 0
        )
        const angles = stated.map((angle) => {
            const up = frame.conventions.isYDown ? -angle : angle
            return SelectedPartAltiumSymbol.#round(((up % 360) + 360) % 360)
        })
        if (row.direction === 'clockwise') angles.reverse()
        const isFull = Math.abs(stated[1] - stated[0]) >= 360
        return {
            ...frame.place(row.center.x, row.center.y),
            radius: frame.length(row.radius),
            startAngle: isFull ? 0 : angles[0],
            endAngle: isFull ? 360 : angles[1],
            width: frame.length(row.stroke_width),
            ...SelectedPartAltiumSymbol.#ink(row)
        }
    }

    /**
     * Returns the color of a line if the sheet states one.
     * @param {object} row Row that states the stroke.
     * @returns {{ color?: string }}
     */
    static #ink(row) {
        const { color } = SelectedPartAltiumSymbolStyle.of(row)
        return color ? { color } : {}
    }

    /**
     * Rounds to the smallest part of a step that Altium Designer stores.
     * @param {number} value Steps or degrees.
     * @returns {number}
     */
    static #round(value) {
        return Number(value.toFixed(5)) + 0
    }
}
