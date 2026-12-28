/**
 * Reads the `pcb_board` rows of a document. A file can hold several boards, for
 * example the parts of a panel, and each of them has a row of its own.
 */
export class EcadBoardRows {
    /**
     * Measures the room that all boards take up together.
     * @param {object[]} boards Rows of the boards.
     * @returns {{ width?: number, height?: number }} Size in millimeters, that of the row itself for a single board.
     */
    static size(boards) {
        if (boards.length < 2) {
            return { width: boards[0]?.width, height: boards[0]?.height }
        }

        return {
            width: EcadBoardRows.#extent(boards, 'x', 'width'),
            height: EcadBoardRows.#extent(boards, 'y', 'height')
        }
    }

    /**
     * Counts the pieces of all outlines. A row without an outline is a
     * rectangle.
     * @param {object[]} boards Rows of the boards.
     * @returns {number}
     */
    static outlineSegmentCount(boards) {
        return boards.reduce((count, { outline, width, height }) => {
            if (Array.isArray(outline) && outline.length > 1) {
                return count + outline.length
            }
            return count + (width && height ? 4 : 0)
        }, 0)
    }

    /**
     * Measures how far boards reach in one direction.
     * @param {object[]} boards Rows of the boards.
     * @param {'x' | 'y'} axis Direction.
     * @param {'width' | 'height'} name Name of the size in this direction.
     * @returns {number | undefined}
     */
    static #extent(boards, axis, name) {
        const places = boards
            .map((board) => [
                Number(board.center?.[axis] ?? 0),
                Number(board[name]) / 2
            ])
            .filter(([center, half]) => Number.isFinite(center + half))
        if (!places.length) return undefined

        return (
            Math.max(...places.map(([center, half]) => center + half)) -
            Math.min(...places.map(([center, half]) => center - half))
        )
    }
}
