import { CircuitJsonPcbHolePrimitiveModel } from 'circuitjson-toolkit/extensions'
import { PcbExactLayers } from './PcbExactLayers.mjs'
import { PcbPadLayers } from './PcbPadLayers.mjs'
import { SelectedPartBoard } from './SelectedPartBoard.mjs'
import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'
import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Fields that hold the place of a row, always a pair. */
const PLACE_FIELDS = [
    ['x', 'y'],
    ['x1', 'y1'],
    ['x2', 'y2']
]

/** Fields that name the layers of a row, also those of its source file. */
const LAYER_FIELDS = ['layer', 'layers', 'source_layer', 'source_layers']

/** Sides of a board as rows and as KiCad files name them. */
const OTHER_SIDES = Object.freeze({
    top: 'bottom',
    bottom: 'top',
    F: 'B',
    B: 'F'
})

/** Inner copper layers, as rows and as KiCad files name them. */
const INNER_LAYER = /^(inner|In)([1-9]\d*)(?=$|\.Cu$)/u

/** Sizes that one angle turns. */
const SIZE_FIELDS = [
    ['width', 'height', 'ccw_rotation'],
    ['outer_width', 'outer_height', 'ccw_rotation'],
    ['radius_x', 'radius_y', 'ccw_rotation'],
    ['hole_width', 'hole_height', 'ccw_rotation']
]

/** Sizes of a rectangular pad whose hole has an angle of its own. */
const RECT_PAD_SIZE_FIELDS = [
    ['rect_pad_width', 'rect_pad_height', 'rect_ccw_rotation'],
    ['hole_width', 'hole_height', 'hole_ccw_rotation']
]

/** Sizes of a pad with an outline of its own, which has no angle left. */
const OUTLINE_PAD_SIZE_FIELDS = [
    ['hole_width', 'hole_height', 'hole_ccw_rotation']
]

/**
 * @typedef {object} Placement
 * @property {{ x: number, y: number }} center Place of the footprint on the board.
 * @property {number} turn Rotation as seen from the top, counter-clockwise.
 * @property {boolean} isBottom Whether the footprint is on the bottom side.
 * @property {number} surface Height of the side it is on.
 * @property {number} swappedInnerLayers Number of inner copper layers that change their order with the side, zero if they keep it.
 * @property {import('./SelectedPartRowConventions.mjs').RowConventions} conventions How the rows count.
 * @property {import('./SelectedPartRowConventions.mjs').RowConventions} frame How the laid out rows count.
 */

/**
 * Lays the footprint of a part out as a library stores it: at the origin, not
 * turned, and on the top side.
 */
export class SelectedPartLibraryRows {
    /**
     * Brings the rows of the footprint into the frame of a library, with one
     * row for every pad.
     * @param {object[]} model Rows of the part.
     * @param {object[]} elements All rows of the board the footprint is on.
     * @param {import('./SelectedPartRowConventions.mjs').RowConventions} [frame] How the returned rows count, as CircuitJSON does without one.
     * @returns {object[]}
     */
    static build(model, elements, frame) {
        const placement = SelectedPartLibraryRows.placement(
            model,
            elements,
            frame
        )
        if (!placement) return model
        const numbers = SelectedPartLibraryRows.#padNumbers(model)
        const rows = CircuitJsonPcbHolePrimitiveModel.canonicalRows(model).map(
            (row) => PcbExactLayers.of(row)
        )
        return PcbPadLayers.join(rows).map((row) => {
            if (row.type === 'cad_component') {
                return SelectedPartLibraryRows.#modelRow(row, placement)
            }
            if (!row.type.startsWith('pcb_')) return row
            if (row.type === 'pcb_component') {
                return {
                    ...row,
                    center: { x: 0, y: 0 },
                    rotation: 0,
                    layer: 'top'
                }
            }
            const laid = SelectedPartLibraryRows.#footprintRow(row, placement)
            const number =
                numbers.get(row.pcb_port_id) || SelectedPartRows.pinNumber(row)
            return ['pcb_smtpad', 'pcb_plated_hole'].includes(row.type) &&
                number
                ? { ...laid, number }
                : laid
        })
    }

    /**
     * Tells where and how the footprint is placed.
     * @param {object[]} model Rows of the part.
     * @param {object[]} elements All rows of the board the footprint is on.
     * @param {import('./SelectedPartRowConventions.mjs').RowConventions} [frame] How the laid out rows count, as CircuitJSON does without one.
     * @returns {Placement | null}
     */
    static placement(
        model,
        elements,
        frame = SelectedPartRowConventions.of([])
    ) {
        const component = model.find((row) => row.type === 'pcb_component')
        if (!component) return null
        const conventions = SelectedPartRowConventions.of(elements)
        const rotation = Number.parseFloat(component.rotation) || 0
        const isBottom = (component.layer?.name || component.layer) === 'bottom'
        const board = SelectedPartBoard.of(elements, component)
        const halfBoard = (Number(board.thickness) || 0) / 2
        return {
            center: component.center || { x: 0, y: 0 },
            turn: conventions.partTurn * rotation,
            isBottom,
            surface: isBottom ? -halfBoard : halfBoard,
            swappedInnerLayers:
                conventions.swapsInnerLayers || frame.swapsInnerLayers
                    ? Math.max((Number(board.num_layers) || 0) - 2, 0)
                    : 0,
            conventions,
            frame
        }
    }

    /**
     * Collects the numbers that the pins of the part give to the pads.
     * @param {object[]} model Rows of the part.
     * @returns {Map<string, string>} Pad numbers by the id of the board port.
     */
    static #padNumbers(model) {
        const pins = new Map(
            model
                .filter((row) => row.type === 'source_port')
                .map((row) => [
                    row.source_port_id,
                    SelectedPartRows.pinNumber(row)
                ])
        )
        return new Map(
            model
                .filter((row) => row.type === 'pcb_port')
                .map((row) => [row.pcb_port_id, pins.get(row.source_port_id)])
        )
    }

    /**
     * Lays out a pad, a hole, or a drawing of the footprint.
     * @param {object} source Row of the footprint.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #footprintRow(source, placement) {
        const row = CircuitJsonPcbHolePrimitiveModel.withUnturnedOutline(source)
        const laid = SelectedPartLibraryRows.#moved(row, placement)
        // These points count from the pad and only turn with the footprint.
        if (Array.isArray(row.pad_outline)) {
            laid.pad_outline = row.pad_outline.map(({ x, y }) =>
                SelectedPartLibraryRows.#turned(x, y, placement)
            )
        }
        if (placement.isBottom) {
            SelectedPartLibraryRows.#turnOver(laid, placement)
            // The points of a trace name their layer each.
            if (row.type === 'pcb_trace') {
                for (const point of laid.route || []) {
                    SelectedPartLibraryRows.#turnOver(point, placement)
                }
            }
        }
        if ('hole_offset_x' in row || 'hole_offset_y' in row) {
            const offset = SelectedPartLibraryRows.#turned(
                Number(row.hole_offset_x) || 0,
                Number(row.hole_offset_y) || 0,
                placement
            )
            laid.hole_offset_x = offset.x
            laid.hole_offset_y = offset.y
        }
        if (row.type.endsWith('_text')) {
            return SelectedPartLibraryRows.#withReading(row, laid, placement)
        }
        return SelectedPartLibraryRows.#withTurnedSizes(row, laid, placement)
    }

    /**
     * Lays out which way a text reads. A text has a side of its own, which can
     * be the one opposite to its footprint. Seen through the board, a readable
     * text is mirrored and a mirrored one readable.
     * @param {object} row Text on the board.
     * @param {object} laid Text in the library frame, which gets its angle.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #withReading(row, laid, { turn, isBottom, conventions, frame }) {
        const isBelow = ({ layer }) => (layer?.name || layer) === 'bottom'
        const sense = ({ itemTurn }, text) =>
            itemTurn[isBelow(text) ? 'bottom' : 'top']
        const angle =
            sense(conventions, row) *
                (Number.parseFloat(row.ccw_rotation) || 0) -
            turn
        // Turning over around the `x` axis also turns the text upside down.
        const flipped = (conventions.flippedAxis === 'y' ? 180 : 0) - angle
        laid.ccw_rotation = SelectedPartLibraryRows.#fullAngle(
            sense(frame, laid) * (isBottom ? flipped : angle)
        )
        // Rows that do not state it mean a text that reads from its own side.
        const isMirrored =
            row.is_mirrored ?? row.is_mirrored_from_top_view ?? isBelow(row)
        const isTurnedOver =
            isBottom &&
            (conventions.mirrorsSidelessTexts ||
                !SelectedPartLibraryRows.#isSideless(row))
        delete laid.is_mirrored_from_top_view
        laid.is_mirrored = isMirrored !== isTurnedOver
        return laid
    }

    /**
     * Tells whether a row is on a layer that belongs to no side of the board,
     * such as `Dwgs.User`.
     * @param {object} row Row on the board.
     * @returns {boolean}
     */
    static #isSideless(row) {
        const name = String(row.source_layer ?? '')
        return Boolean(name) && !/^(?:[FB]|In\d+)\./u.test(name)
    }

    /**
     * Names the layers of a row or a route point as seen from the other side.
     * @param {object} entry Own copy of a row or a point, which gets the names.
     * @param {Placement} placement Placement on the board.
     * @returns {void}
     */
    static #turnOver(entry, placement) {
        for (const field of LAYER_FIELDS) {
            if (!(field in entry)) continue
            entry[field] = SelectedPartLibraryRows.#otherSide(
                entry[field],
                placement
            )
        }
    }

    /**
     * Names the same layers as seen from the other side of the board.
     * @param {any} value Layer, or a list of layers.
     * @param {Placement} placement Placement on the board.
     * @returns {any} Layers. Those that are on no side stay as they are.
     */
    static #otherSide(value, placement) {
        if (Array.isArray(value)) {
            return value.map((layer) =>
                SelectedPartLibraryRows.#otherSide(layer, placement)
            )
        }
        const name = value?.name || value
        if (typeof name !== 'string') return value
        const count = placement.swappedInnerLayers
        return name
            .replace(
                /^(?:(top|bottom)$|([FB])(?=\.))/u,
                (side) => OTHER_SIDES[side]
            )
            .replace(INNER_LAYER, (layer, start, number) =>
                number <= count ? start + (count + 1 - number) : layer
            )
    }

    /**
     * Copies a value and brings every place in it into the library frame.
     * @param {any} value Row or a part of it.
     * @param {Placement} placement Placement on the board.
     * @returns {any}
     */
    static #moved(value, placement) {
        if (Array.isArray(value)) {
            return value.map((entry) =>
                SelectedPartLibraryRows.#moved(entry, placement)
            )
        }
        if (!value || typeof value !== 'object') return value
        const moved = Object.fromEntries(
            Object.entries(value).map(([field, entry]) => [
                field,
                field === 'metadata'
                    ? entry
                    : SelectedPartLibraryRows.#moved(entry, placement)
            ])
        )
        for (const [x, y] of PLACE_FIELDS) {
            if (typeof value[x] !== 'number' || typeof value[y] !== 'number') {
                continue
            }
            const place = SelectedPartLibraryRows.#turned(
                value[x] - placement.center.x,
                value[y] - placement.center.y,
                placement
            )
            moved[x] = place.x
            moved[y] = place.y
        }
        return moved
    }

    /**
     * Turns a distance on the board into the library frame.
     * @param {number} x Distance along the board.
     * @param {number} y Distance as the rows count it.
     * @param {Placement} placement Placement on the board.
     * @returns {{ x: number, y: number }}
     */
    static #turned(x, y, { turn, isBottom, conventions, frame }) {
        const up = conventions.isYDown ? -y : y
        const radians = (turn * Math.PI) / 180
        const cos = Math.cos(radians)
        const sin = Math.sin(radians)
        const local = { x: x * cos + up * sin, y: up * cos - x * sin }
        // A footprint on the bottom side is seen through the board.
        if (isBottom) local[conventions.flippedAxis] *= -1
        if (frame.isYDown) local.y *= -1
        return {
            x: SelectedPartLibraryRows.#round(local.x),
            y: SelectedPartLibraryRows.#round(local.y)
        }
    }

    /**
     * Turns an angle on the board into the library frame.
     * @param {unknown} value Angle as the rows state it.
     * @param {Placement} placement Placement on the board.
     * @returns {number} Angle from 0 to 360, in the sense of the frame.
     */
    static #angle(value, { turn, isBottom, conventions, frame }) {
        const sense = conventions.itemTurn[isBottom ? 'bottom' : 'top']
        const angle = sense * (Number.parseFloat(value) || 0) - turn
        return SelectedPartLibraryRows.#fullAngle(
            frame.itemTurn.top * (isBottom ? -angle : angle)
        )
    }

    /**
     * Turns the sizes of a row back. Rows state a quarter turn as swapped
     * sizes, so a footprint placed at 90 degrees has its pads swapped too.
     * @param {object} row Row on the board.
     * @param {object} laid Row in the library frame, which gets the sizes.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #withTurnedSizes(row, laid, placement) {
        const fields = Array.isArray(row.pad_outline)
            ? OUTLINE_PAD_SIZE_FIELDS
            : 'rect_pad_width' in row
              ? RECT_PAD_SIZE_FIELDS
              : SIZE_FIELDS
        let shared = null
        for (const [width, height, angle] of fields) {
            if (!(width in row) || !(height in row)) continue
            const own = SelectedPartLibraryRows.#angle(row[angle], placement)
            shared ??= SelectedPartLibraryRows.#quarters(own) === null ? own : 0
            // A slot counts its angle from the pad it is in.
            const quarters = SelectedPartLibraryRows.#quarters(own - shared)
            if (quarters !== null && quarters % 2) {
                laid[width] = row[height]
                laid[height] = row[width]
            }
            const turn = quarters === null ? own : shared
            if (turn || angle in row) laid[angle] = turn
        }
        if (
            shared &&
            row.type === 'pcb_smtpad' &&
            ['rect', 'pill'].includes(row.shape)
        ) {
            laid.shape = 'rotated_' + row.shape
        }
        return laid
    }

    /**
     * Lays out a 3D model. Boards of KiCad and Altium state the place of a model
     * inside its footprint as KiCad counts it, other documents only its place
     * on the board. KiCad turns a footprint over around its `x` axis. One that
     * turned over around the other axis lies half a turn further.
     * @param {object} row CAD component row.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #modelRow(row, placement) {
        if (row.model_offset || row.model_rotation || row.model_scale) {
            const offset = { x: 0, y: 0, z: 0, ...row.model_offset }
            const turned = { x: 0, y: 0, z: 0, ...row.model_rotation }
            if (
                placement.isBottom &&
                placement.conventions.flippedAxis === 'x'
            ) {
                offset.x = 0 - offset.x
                offset.y = 0 - offset.y
                turned.z = SelectedPartLibraryRows.#fullAngle(turned.z + 180)
            }
            return {
                ...row,
                layer: 'top',
                position: { x: 0, y: 0, z: 0 },
                rotation: { x: 0, y: 0, z: 0 },
                model_offset: offset,
                model_rotation: turned,
                scale: { x: 1, y: 1, z: 1, ...row.model_scale }
            }
        }
        const { center, isBottom, surface, turn: partTurn } = placement
        const { conventions, frame } = placement
        const position = { x: center.x, y: center.y, z: surface }
        Object.assign(position, row.position)
        const height = (Number(position.z) || 0) - surface
        const turn = { x: 0, y: 0, z: 0, ...row.rotation }
        return {
            ...row,
            layer: 'top',
            position: {
                ...SelectedPartLibraryRows.#moved(position, placement),
                z: SelectedPartLibraryRows.#round(isBottom ? -height : height)
            },
            rotation: {
                ...turn,
                z: SelectedPartLibraryRows.#fullAngle(
                    frame.partTurn *
                        (conventions.partTurn *
                            (Number.parseFloat(turn.z) || 0) -
                            partTurn)
                )
            }
        }
    }

    /**
     * Counts the quarter turns in an angle.
     * @param {number} angle Angle in degrees.
     * @returns {number | null} Number of quarter turns, or null for other angles.
     */
    static #quarters(angle) {
        const quarters = Math.round(angle / 90)
        return Math.abs(angle - quarters * 90) < 0.001 ? quarters : null
    }

    /**
     * Brings an angle between 0 and 360 degrees.
     * @param {number} angle Angle in degrees.
     * @returns {number}
     */
    static #fullAngle(angle) {
        const full = SelectedPartLibraryRows.#round(((angle % 360) + 360) % 360)
        return full === 360 ? 0 : full
    }

    /**
     * Rounds to the nanometer, the grid of KiCad boards.
     * @param {number} value Length in millimeters or angle in degrees.
     * @returns {number}
     */
    static #round(value) {
        return Number(value.toFixed(6)) + 0
    }
}
