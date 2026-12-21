import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'
import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Fields that hold the place of a row, always a pair. */
const PLACE_FIELDS = [
    ['x', 'y'],
    ['x1', 'y1'],
    ['x2', 'y2']
]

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

/**
 * @typedef {object} Placement
 * @property {{ x: number, y: number }} center Place of the footprint on the board.
 * @property {number} rotation Rotation as the rows state it.
 * @property {number} turn Rotation as seen from the top, counter-clockwise.
 * @property {boolean} isBottom Whether the footprint is on the bottom side.
 * @property {number} surface Height of the side it is on.
 * @property {import('./SelectedPartRowConventions.mjs').RowConventions} conventions How the rows count.
 */

/**
 * Lays the footprint of a part out as a library stores it: at the origin, not
 * turned, on the top side, and with `y` counting up.
 */
export class SelectedPartLibraryRows {
    /**
     * Brings the rows of the footprint into the frame of a library.
     * @param {object[]} model Rows of the part.
     * @param {object[]} elements All rows of the board the footprint is on.
     * @returns {object[]}
     */
    static build(model, elements) {
        const placement = SelectedPartLibraryRows.placement(model, elements)
        if (!placement) return model
        const numbers = SelectedPartLibraryRows.#padNumbers(model)
        const isSideStated = SelectedPartLibraryRows.#isPadSideStated(
            model,
            placement
        )
        return model.map((row) => {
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
            if (row.type === 'pcb_smtpad' && !isSideStated) laid.layer = 'top'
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
     * @returns {Placement | null}
     */
    static placement(model, elements) {
        const component = model.find((row) => row.type === 'pcb_component')
        if (!component) return null
        const conventions = SelectedPartRowConventions.of(elements)
        const rotation = Number.parseFloat(component.rotation) || 0
        const isBottom = (component.layer?.name || component.layer) === 'bottom'
        const board = elements.find((element) => element?.type === 'pcb_board')
        const halfBoard = (Number(board?.thickness) || 0) / 2
        return {
            center: component.center || { x: 0, y: 0 },
            rotation,
            turn: conventions.partTurn * rotation,
            isBottom,
            surface: isBottom ? -halfBoard : halfBoard,
            conventions
        }
    }

    /**
     * Tells whether the pads state the side they are on. Rows that name the
     * same side for every pad say nothing about a footprint on the other one.
     * @param {object[]} model Rows of the part.
     * @param {Placement} placement Placement on the board.
     * @returns {boolean}
     */
    static #isPadSideStated(model, { isBottom, conventions }) {
        return (
            conventions.hasPadSides ||
            !isBottom ||
            model.some(
                (row) =>
                    row.type === 'pcb_smtpad' &&
                    (row.layer?.name || row.layer) === 'bottom'
            )
        )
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
     * @param {object} row Row of the footprint.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #footprintRow(row, placement) {
        const laid = SelectedPartLibraryRows.#moved(row, placement)
        if (placement.isBottom) {
            const layer = row.layer?.name || row.layer
            if (layer === 'bottom') laid.layer = 'top'
            if (layer === 'top') laid.layer = 'bottom'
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
            laid.ccw_rotation = SelectedPartLibraryRows.#angle(
                row.ccw_rotation,
                placement
            )
            if (row.is_mirrored) laid.is_mirrored = !placement.isBottom
            return laid
        }
        return SelectedPartLibraryRows.#withTurnedSizes(row, laid, placement)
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
    static #turned(x, y, { turn, isBottom, conventions }) {
        const up = conventions.isYDown ? -y : y
        const radians = (turn * Math.PI) / 180
        const cos = Math.cos(radians)
        const sin = Math.sin(radians)
        const local = { x: x * cos + up * sin, y: up * cos - x * sin }
        // A footprint on the bottom side is seen through the board.
        if (isBottom) local[conventions.flippedAxis] *= -1
        return {
            x: SelectedPartLibraryRows.#round(local.x),
            y: SelectedPartLibraryRows.#round(local.y)
        }
    }

    /**
     * Turns an angle on the board into the library frame.
     * @param {unknown} value Angle as the rows state it.
     * @param {Placement} placement Placement on the board.
     * @returns {number} Angle from 0 to 360, counter-clockwise.
     */
    static #angle(value, { turn, isBottom, conventions }) {
        const sense = conventions.itemTurn[isBottom ? 'bottom' : 'top']
        const angle = sense * (Number.parseFloat(value) || 0) - turn
        return SelectedPartLibraryRows.#fullAngle(isBottom ? -angle : angle)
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
        const fields =
            'rect_pad_width' in row ? RECT_PAD_SIZE_FIELDS : SIZE_FIELDS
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
     * Lays out a 3D model. KiCad boards state the place of a model inside its
     * footprint, other documents only its place on the board.
     * @param {object} row CAD component row.
     * @param {Placement} placement Placement on the board.
     * @returns {object}
     */
    static #modelRow(row, placement) {
        if (row.model_offset || row.model_rotation || row.model_scale) {
            return {
                ...row,
                layer: 'top',
                position: { x: 0, y: 0, z: 0, ...row.model_offset },
                rotation: { x: 0, y: 0, z: 0, ...row.model_rotation },
                scale: { x: 1, y: 1, z: 1, ...row.model_scale }
            }
        }
        const { center, isBottom, surface, rotation } = placement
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
                    (Number.parseFloat(turn.z) || 0) - rotation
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
