import { SelectedPartOutlinePoint } from './SelectedPartOutlinePoint.mjs'

/** Shorter sides of an outline give no angle, in millimeters. */
const SMALLEST_SIDE = 0.01

/** Boxes whose sizes differ by a smaller share count as equal. */
const SAME_SIZE = 0.001

/** Largest distance between an outline and a box that it fills, in millimeters. */
const SAME_PLACE = 0.01

/** Points that stand for a round corner of a box. */
const CORNER_STEPS = 6

/**
 * Box with round corners.
 * @typedef {{ x: number, y: number, width: number, height: number, rotation: number, cornerRadius: number }} PadBox
 */

/**
 * Finds the rectangle, which may be turned and have round corners, that an
 * outline describes. Altium Designer has pads of this shape.
 */
export class SelectedPartAltiumPadBox {
    /**
     * Tells whether an outline is the box itself, not a shape inside of it.
     * @param {PadBox} box Smallest box around the outline.
     * @param {{ x: number, y: number }[]} points Corners of the outline.
     * @returns {boolean}
     */
    static isFilled(box, points) {
        return (
            points.every(
                (point) =>
                    SelectedPartAltiumPadBox.#edgeDistance(box, point) <=
                    SAME_PLACE
            ) &&
            SelectedPartAltiumPadBox.#corners(box).every((corner) =>
                points.some(
                    (start, index) =>
                        SelectedPartOutlinePoint.distance(
                            corner,
                            start,
                            points[(index + 1) % points.length]
                        ) <= SAME_PLACE
                )
            )
        )
    }

    /**
     * Returns the distance from a point to the edge of a box.
     * @param {PadBox} box Box.
     * @param {{ x: number, y: number }} point Point.
     * @returns {number}
     */
    static #edgeDistance(box, point) {
        const radians = (box.rotation * Math.PI) / 180
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
        const [x, y] = [point.x - box.x, point.y - box.y]
        const radius = box.cornerRadius
        // Distances to the box between the centers of its round corners.
        const right = Math.abs(x * cos + y * sin) - box.width / 2 + radius
        const up = Math.abs(y * cos - x * sin) - box.height / 2 + radius
        return Math.abs(
            Math.hypot(Math.max(right, 0), Math.max(up, 0)) +
                Math.min(Math.max(right, up), 0) -
                radius
        )
    }

    /**
     * Returns points on the corners of a box.
     * @param {PadBox} box Box.
     * @returns {{ x: number, y: number }[]}
     */
    static #corners(box) {
        const radians = (box.rotation * Math.PI) / 180
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
        const radius = box.cornerRadius
        const steps = radius > 0 ? CORNER_STEPS : 0
        const [right, up] = [box.width / 2 - radius, box.height / 2 - radius]
        return [
            [1, 1],
            [-1, 1],
            [-1, -1],
            [1, -1]
        ].flatMap(([toRight, toUp]) =>
            Array.from({ length: steps + 1 }, (_, step) => {
                const angle = steps ? (step * Math.PI) / 2 / steps : 0
                const x = toRight * (right + radius * Math.cos(angle))
                const y = toUp * (up + radius * Math.sin(angle))
                return {
                    x: box.x + x * cos - y * sin,
                    y: box.y + x * sin + y * cos
                }
            })
        )
    }

    /**
     * Returns the smallest box around points. One of its sides always lies on a
     * side of the outline. The box that is not turned goes first, then those on
     * the longest sides, so that others have to be really smaller.
     * @param {{ x: number, y: number }[]} points Corners of an outline.
     * @returns {{ x: number, y: number, width: number, height: number, rotation: number, cornerRadius: number }} Center, size, angle in degrees, and round corners.
     */
    static around(points) {
        const sides = points
            .map((point, index) => {
                const next = points[(index + 1) % points.length]
                return { x: next.x - point.x, y: next.y - point.y }
            })
            .filter(({ x, y }) => Math.hypot(x, y) > SMALLEST_SIDE)
            .sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))
        const angles = sides.map(({ x, y }) => {
            const angle = (Math.atan2(y, x) * 180) / Math.PI
            // Boxes repeat after a quarter turn.
            const rest = angle - Math.round(angle / 90) * 90
            return Number(rest.toFixed(4)) + 0
        })
        let smallest = null
        for (const angle of new Set([0, ...angles])) {
            const box = SelectedPartAltiumPadBox.#turnedBox(points, angle)
            const size = box.width * box.height
            if (!smallest || size < smallest.size * (1 - SAME_SIZE)) {
                smallest = { box, size }
            }
        }
        return smallest.box
    }

    /**
     * Returns the box around points whose sides have a given angle. Its corners
     * are as round as at least three corners of the outline.
     * @param {{ x: number, y: number }[]} points Points.
     * @param {number} rotation Angle in degrees.
     * @returns {{ x: number, y: number, width: number, height: number, rotation: number, cornerRadius: number }} Center, size, angle, and round corners.
     */
    static #turnedBox(points, rotation) {
        const cosine = Math.cos((rotation * Math.PI) / 180)
        const sine = Math.sin((rotation * Math.PI) / 180)
        const xs = points.map(({ x, y }) => x * cosine + y * sine)
        const ys = points.map(({ x, y }) => y * cosine - x * sine)
        const [left, right] = [Math.min(...xs), Math.max(...xs)]
        const [bottom, top] = [Math.min(...ys), Math.max(...ys)]
        const middle = { x: (left + right) / 2, y: (bottom + top) / 2 }
        const radii = [Infinity, Infinity, Infinity, Infinity]
        xs.forEach((x, index) => {
            // The widest curve that still holds a point follows from its
            // distances to the two sides of the nearest corner.
            const a = Math.min(x - left, right - x)
            const b = Math.min(ys[index] - bottom, top - ys[index])
            const corner =
                (x > (left + right) / 2 ? 1 : 0) +
                (ys[index] > (bottom + top) / 2 ? 2 : 0)
            radii[corner] = Math.min(
                radii[corner],
                a + b + Math.sqrt(2 * a * b)
            )
        })
        // One radius stands for all corners: three of them are that round.
        const cornerRadius = Math.min(
            (right - left) / 2,
            (top - bottom) / 2,
            radii.sort((first, second) => first - second)[1]
        )
        return {
            x: middle.x * cosine - middle.y * sine,
            y: middle.x * sine + middle.y * cosine,
            width: right - left,
            height: top - bottom,
            rotation,
            // Rounded places of points are no curve.
            cornerRadius: cornerRadius < SMALLEST_SIDE ? 0 : cornerRadius
        }
    }
}
