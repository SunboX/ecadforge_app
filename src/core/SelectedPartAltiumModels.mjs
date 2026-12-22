import { SelectedPartModelRows } from './SelectedPartModelRows.mjs'

/** Millimeters in a mil, the unit of footprints in Altium Designer. */
const MIL = 0.0254

/** Axes in the order in which a model turns around them. */
const AXES = Object.freeze(['x', 'y', 'z'])

/**
 * Places the 3D models of a part in a footprint library for Altium Designer.
 */
export class SelectedPartAltiumModels {
    /**
     * Lists the bodies of a footprint, each with its file. A file that shows
     * several bodies is listed once for each of them.
     * @param {object[]} rows Rows laid out as a library stores them.
     * @param {object[]} models Packaged 3D models.
     * @param {import('./SelectedPartLibraryRows.mjs').Placement | null} placement Placement of the footprint on the board.
     * @returns {object[]} Models with their place in mil and their turn in degrees.
     */
    static build(rows, models, placement) {
        const shown = SelectedPartModelRows.build(rows, models, placement)
        const files = new Map(
            shown.models.map((entry) => [
                SelectedPartModelRows.path(entry),
                entry
            ])
        )
        return shown.rows
            .filter(
                (row) =>
                    row.type === 'cad_component' && files.has(row.model_path)
            )
            .map((row) => ({
                ...files.get(row.model_path),
                // The place below already turns generated models upright.
                generated: false,
                transform: SelectedPartAltiumModels.#transform(row)
            }))
    }

    /**
     * Converts the place of a model. Altium Designer turns models around `x`,
     * then `y`, then `z` as KiCad does, but counts the angles the other way.
     * @param {object} row CAD component row of the footprint.
     * @returns {{ offsetMil: { x: number, y: number, z: number }, rotationDeg: { x: number, y: number, z: number } }}
     */
    static #transform(row) {
        const isStated = Boolean(row.model_offset || row.model_rotation)
        const sense = isStated ? -1 : 1
        const turn = isStated ? row.model_rotation : row.rotation
        const rotationDeg = SelectedPartAltiumModels.#axes(
            (axis) => sense * SelectedPartAltiumModels.#number(turn?.[axis])
        )
        const origin = SelectedPartAltiumModels.#turned(
            row.model_origin_position,
            rotationDeg
        )
        return {
            offsetMil: SelectedPartAltiumModels.#axes((axis) => {
                const place =
                    SelectedPartAltiumModels.#number(row.position?.[axis]) +
                    SelectedPartAltiumModels.#number(row.model_offset?.[axis])
                return Number(((place - origin[axis]) / MIL).toFixed(4)) + 0
            }),
            rotationDeg
        }
    }

    /**
     * Turns the point of a model that lies at its place.
     * @param {{ x?: number, y?: number, z?: number } | undefined} point Point in the model, by default its origin.
     * @param {{ x: number, y: number, z: number }} rotation Degrees, counter-clockwise.
     * @returns {{ x: number, y: number, z: number }}
     */
    static #turned(point, rotation) {
        const place = SelectedPartAltiumModels.#axes((axis) =>
            SelectedPartAltiumModels.#number(point?.[axis])
        )
        AXES.forEach((axis, index) => {
            const [first, second] = [
                AXES[(index + 1) % 3],
                AXES[(index + 2) % 3]
            ]
            const radians = (rotation[axis] * Math.PI) / 180
            const [a, b] = [place[first], place[second]]
            place[first] = a * Math.cos(radians) - b * Math.sin(radians)
            place[second] = a * Math.sin(radians) + b * Math.cos(radians)
        })
        return place
    }

    /**
     * Builds a value for each axis.
     * @param {(axis: string) => number} value Returns the value of an axis.
     * @returns {{ x: number, y: number, z: number }}
     */
    static #axes(value) {
        return { x: value('x') + 0, y: value('y') + 0, z: value('z') + 0 }
    }

    /**
     * Reads a number.
     * @param {unknown} value Length or angle, which may be missing.
     * @returns {number}
     */
    static #number(value) {
        return Number.parseFloat(value) || 0
    }
}
