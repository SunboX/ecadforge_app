/** Largest angle that one line of a round corner covers, in degrees. */
const LARGEST_STEP = 15

/** Shorter lengths, in millimeters, are none. */
const NO_LENGTH = 1e-4

/**
 * @typedef {object} RoundedRect
 * @property {'circle' | 'line' | 'area'} kind Simplest shape that covers the same area.
 * @property {number} radius Radius of the corners.
 * @property {{ x: number, y: number }[]} ends Both ends of the line through the middle of a shape with round ends.
 * @property {{ x: number, y: number }[]} corners Outline of the shape, counter-clockwise.
 */

/**
 * Reads rectangles with round corners. CircuitJSON states a shape with round
 * ends as a pill, or as a rectangle whose corners meet.
 */
export class SelectedPartRoundedRect {
    /**
     * Describes the shape of a row.
     * @param {{ type: string, center: { x: number, y: number }, width: number, height: number, corner_radius?: number, ccw_rotation?: number }} row Drawing row with `y` counting up.
     * @returns {RoundedRect | null} Shape in millimeters, or null for a rectangle with sharp corners.
     */
    static of(row) {
        const half = Math.min(row.width, row.height) / 2
        const radius = row.type.endsWith('_pill')
            ? half
            : Math.min(half, Number(row.corner_radius) || 0)
        if (!(radius > 0)) return null

        const [x, y] = [row.width / 2 - radius, row.height / 2 - radius]
        const radians = ((Number(row.ccw_rotation) || 0) * Math.PI) / 180
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
        const at = (right, up) => ({
            x: row.center.x + right * cos - up * sin,
            y: row.center.y + right * sin + up * cos
        })
        const steps = 90 / LARGEST_STEP
        const corners = [
            [1, 1],
            [-1, 1],
            [-1, -1],
            [1, -1]
        ].flatMap(([right, up], quarter) =>
            Array.from({ length: steps + 1 }, (_, step) => {
                const angle =
                    ((quarter * 90 + step * LARGEST_STEP) * Math.PI) / 180
                return at(
                    right * x + radius * Math.cos(angle),
                    up * y + radius * Math.sin(angle)
                )
            })
        )
        const isRoundEnded = x < NO_LENGTH || y < NO_LENGTH
        return {
            kind: !isRoundEnded
                ? 'area'
                : x < NO_LENGTH && y < NO_LENGTH
                  ? 'circle'
                  : 'line',
            radius,
            ends: [at(-x, -y), at(x, y)],
            corners
        }
    }
}
