/**
 * Collects points and areas in bounds of SVG coordinates. Empty bounds are
 * null.
 */
export class SvgBounds {
    /**
     * Includes one point.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} bounds Current bounds.
     * @param {{ x: number, y: number }} point Point.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number }}
     */
    static withPoint(bounds, { x, y }) {
        if (!bounds) return { minX: x, minY: y, maxX: x, maxY: y }

        return {
            minX: Math.min(bounds.minX, x),
            minY: Math.min(bounds.minY, y),
            maxX: Math.max(bounds.maxX, x),
            maxY: Math.max(bounds.maxY, y)
        }
    }

    /**
     * Includes a list of points.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} bounds Current bounds.
     * @param {{ x: number, y: number }[]} points Points.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static withPoints(bounds, points) {
        return points.reduce(SvgBounds.withPoint, bounds)
    }

    /**
     * Merges two bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} bounds Current bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} other Other bounds.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static merge(bounds, other) {
        if (!other) return bounds

        return SvgBounds.withPoints(bounds, [
            { x: other.minX, y: other.minY },
            { x: other.maxX, y: other.maxY }
        ])
    }

    /**
     * Widens bounds on all sides.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} bounds Current bounds.
     * @param {{ x: number, y: number }} extent Added length per direction.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static widen(bounds, extent) {
        if (!bounds) return null

        return {
            minX: bounds.minX - extent.x,
            minY: bounds.minY - extent.y,
            maxX: bounds.maxX + extent.x,
            maxY: bounds.maxY + extent.y
        }
    }
}
