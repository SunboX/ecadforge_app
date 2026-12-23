/** Smaller distances to an outline, in millimeters, leave no room for a pad. */
const SMALLEST_ROOM = 0.05

/** Steps of the search end below this length, in millimeters. */
const SMALLEST_STEP = 0.001

/** Directions in which the search looks for more room. */
const DIRECTIONS = Object.freeze([
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [0.7, 0.7],
    [-0.7, 0.7],
    [-0.7, -0.7],
    [0.7, -0.7]
])

/**
 * Measures how much room outlines have around a point inside of them.
 */
export class SelectedPartOutlinePoint {
    /**
     * Returns a point inside an outline: the stated one, or one with much room
     * around it if the stated one lies at the edge, outside, or nowhere.
     * @param {{ x?: number, y?: number }} place Stated place.
     * @param {{ x: number, y: number }[]} outline Corners of the outline.
     * @returns {{ x: number, y: number }}
     */
    static near({ x, y }, outline) {
        if (Number.isFinite(x) && Number.isFinite(y)) {
            const stated = { x, y }
            if (
                SelectedPartOutlinePoint.room(outline, stated) >= SMALLEST_ROOM
            ) {
                return stated
            }
        }
        return SelectedPartOutlinePoint.#inside(outline)
    }

    /**
     * Returns the distance from a point or from a line to the outline.
     * @param {{ x: number, y: number }[]} outline Corners of the outline.
     * @param {{ x: number, y: number }} place Point, or middle of the line.
     * @param {number} [half] Half of the length of the line.
     * @param {number} [rotation] Angle of the line in degrees.
     * @returns {number} Distance, or zero for a line that leaves the outline.
     */
    static room(outline, place, half = 0, rotation = 0) {
        const radians = (rotation * Math.PI) / 180
        const [x, y] = [half * Math.cos(radians), half * Math.sin(radians)]
        const start = { x: place.x - x, y: place.y - y }
        const end = { x: place.x + x, y: place.y + y }
        if (!SelectedPartOutlinePoint.#holds(outline, start)) return 0
        let room = Infinity
        outline.forEach((corner, index) => {
            const next = outline[(index + 1) % outline.length]
            room = Math.min(
                room,
                SelectedPartOutlinePoint.#gap(start, end, corner, next)
            )
        })
        return room
    }

    /**
     * Finds a point with much room around it. The middle of the longest cut
     * through the outline always lies inside, and steps to more room follow.
     * @param {{ x: number, y: number }[]} outline Corners of the outline.
     * @returns {{ x: number, y: number }}
     */
    static #inside(outline) {
        let best = null
        const heights = [...new Set(outline.map(({ y }) => y))].sort(
            (a, b) => a - b
        )
        for (const [index, height] of heights.slice(1).entries()) {
            const y = (heights[index] + height) / 2
            const cuts = SelectedPartOutlinePoint.#cuts(outline, y)
            for (let start = 0; start + 1 < cuts.length; start += 2) {
                const point = { x: (cuts[start] + cuts[start + 1]) / 2, y }
                const room = SelectedPartOutlinePoint.room(outline, point)
                if (!best || room > best.room) best = { point, room }
            }
        }
        if (!best) return outline[0]
        let step = Math.max(best.room, SMALLEST_ROOM)
        while (step > SMALLEST_STEP) {
            const { point } = best
            for (const [right, up] of DIRECTIONS) {
                const next = {
                    x: point.x + right * step,
                    y: point.y + up * step
                }
                const room = SelectedPartOutlinePoint.room(outline, next)
                if (room > best.room) best = { point: next, room }
            }
            if (best.point === point) step /= 2
        }
        return best.point
    }

    /**
     * Tells whether a point lies inside an outline.
     * @param {{ x: number, y: number }[]} outline Corners of the outline.
     * @param {{ x: number, y: number }} point Point.
     * @returns {boolean}
     */
    static #holds(outline, { x, y }) {
        return (
            SelectedPartOutlinePoint.#cuts(outline, y).filter((cut) => cut > x)
                .length %
                2 ===
            1
        )
    }

    /**
     * Returns where a horizontal line crosses the outline.
     * @param {{ x: number, y: number }[]} outline Corners of the outline.
     * @param {number} y Height of the line.
     * @returns {number[]} Places from left to right.
     */
    static #cuts(outline, y) {
        return outline
            .flatMap((corner, index) => {
                const next = outline[(index + 1) % outline.length]
                if (corner.y > y === next.y > y) return []
                const share = (y - corner.y) / (next.y - corner.y)
                return [corner.x + share * (next.x - corner.x)]
            })
            .sort((a, b) => a - b)
    }

    /**
     * Returns the distance between two lines.
     * @param {{ x: number, y: number }} a Start of the first line.
     * @param {{ x: number, y: number }} b End of the first line.
     * @param {{ x: number, y: number }} c Start of the second line.
     * @param {{ x: number, y: number }} d End of the second line.
     * @returns {number} Distance, or zero for lines that cross.
     */
    static #gap(a, b, c, d) {
        const side = (from, to, point) =>
            Math.sign(
                (to.x - from.x) * (point.y - from.y) -
                    (to.y - from.y) * (point.x - from.x)
            )
        const isCrossing =
            side(a, b, c) * side(a, b, d) < 0 &&
            side(c, d, a) * side(c, d, b) < 0
        if (isCrossing) return 0
        const { distance } = SelectedPartOutlinePoint
        return Math.min(
            distance(a, c, d),
            distance(b, c, d),
            distance(c, a, b),
            distance(d, a, b)
        )
    }

    /**
     * Returns the distance from a point to a line.
     * @param {{ x: number, y: number }} point Point.
     * @param {{ x: number, y: number }} start Start of the line.
     * @param {{ x: number, y: number }} end End of the line.
     * @returns {number}
     */
    static distance(point, start, end) {
        const [x, y] = [end.x - start.x, end.y - start.y]
        const length = x ** 2 + y ** 2
        const along = length
            ? ((point.x - start.x) * x + (point.y - start.y) * y) / length
            : 0
        const share = Math.min(1, Math.max(0, along))
        return Math.hypot(
            start.x + share * x - point.x,
            start.y + share * y - point.y
        )
    }
}
