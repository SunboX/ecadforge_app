/**
 * Converts between board coordinates and the points of a PCB drawing. A board
 * that counts `y` up is drawn turned over, and its drawing states the sum of
 * both `y` values. All other drawings use board coordinates.
 */
export class PcbDrawingFrame {
    static #Y_SUM_ATTRIBUTE = 'data-pcb-y-sum'

    /**
     * Reads the frame of a drawing.
     * @param {string | { getAttribute?: (name: string) => string | null } | null | undefined} drawing SVG markup or SVG node.
     * @returns {number | null} Sum of a board `y` and its drawn `y`, or `null` for a drawing in board coordinates.
     */
    static ySum(drawing) {
        const value =
            typeof drawing === 'string'
                ? drawing.match(/<svg\b[^>]*\sdata-pcb-y-sum="([^"]*)"/u)?.[1]
                : drawing?.getAttribute?.(PcbDrawingFrame.#Y_SUM_ATTRIBUTE)
        const ySum = Number.parseFloat(value ?? '')

        return Number.isFinite(ySum) ? ySum : null
    }

    /**
     * Converts a board point to the drawing, or a drawn point to the board.
     * @template {{ x: number, y: number } | null} T
     * @param {T} point Point to convert.
     * @param {number | null} ySum Frame of the drawing.
     * @returns {T}
     */
    static point(point, ySum) {
        return point && ySum !== null ? { ...point, y: ySum - point.y } : point
    }

    /**
     * Converts board bounds to the drawing, or drawn bounds to the board.
     * @template {{ x: number, y: number, width: number, height: number } | null} T
     * @param {T} bounds Bounds with their lowest corner.
     * @param {number | null} ySum Frame of the drawing.
     * @returns {T}
     */
    static bounds(bounds, ySum) {
        return bounds && ySum !== null
            ? { ...bounds, y: ySum - bounds.y - bounds.height }
            : bounds
    }
}
