import { SvgAffineMatrix } from './SvgAffineMatrix.mjs'
import { SvgBounds } from './SvgBounds.mjs'
import { SvgPathBoundsResolver } from './SvgPathBoundsResolver.mjs'
import { SvgTagAttributes } from './SvgTagAttributes.mjs'

/**
 * Resolves the area that one rendered SVG shape covers.
 */
export class SvgShapeBoundsResolver {
    /** Shapes whose area can be read from their start tag. */
    static #SHAPES = new Set([
        'circle',
        'ellipse',
        'line',
        'path',
        'polygon',
        'polyline',
        'rect'
    ])

    /**
     * Tells whether a tag draws a shape.
     * @param {string} name Tag name.
     * @returns {boolean}
     */
    static isShape(name) {
        return SvgShapeBoundsResolver.#SHAPES.has(name)
    }

    /**
     * Resolves the covered area with the drawn width of the line around it.
     * @param {string} name Tag name.
     * @param {string} attributes Attribute text of the start tag.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} matrix Transform of the shape, its own included.
     * @param {number} strokeWidth Width of the drawn line in units of the shape.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static resolve(name, attributes, matrix, strokeWidth) {
        const shape = SvgShapeBoundsResolver.#shape(name, attributes, matrix)
        if (!shape?.bounds) return null

        const halfWidth = strokeWidth / 2
        const bounds = SvgBounds.widen(
            shape.bounds,
            SvgAffineMatrix.ellipseExtent(
                matrix,
                shape.rx + halfWidth,
                shape.ry + halfWidth
            )
        )
        return Object.values(bounds).every(Number.isFinite) ? bounds : null
    }

    /**
     * Resolves a shape as the bounds of its mapped points and the radii of
     * the round ends around them. So round shapes stay exact when turned.
     * @param {string} name Tag name.
     * @param {string} attributes Attribute text of the start tag.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} matrix Transform of the shape.
     * @returns {{ bounds: { minX: number, minY: number, maxX: number, maxY: number } | null, rx: number, ry: number } | null}
     */
    static #shape(name, attributes, matrix) {
        const optional = (attribute) =>
            SvgTagAttributes.number(attributes, attribute)
        const length = (attribute) => optional(attribute) ?? 0
        const points = (list, rx = 0, ry = 0) => ({
            bounds: SvgBounds.withPoints(
                null,
                list.map((point) => SvgAffineMatrix.point(matrix, point))
            ),
            rx,
            ry
        })

        if (name === 'line') {
            return points([
                { x: length('x1'), y: length('y1') },
                { x: length('x2'), y: length('y2') }
            ])
        }
        if (name === 'circle' || name === 'ellipse') {
            const rx = length(name === 'circle' ? 'r' : 'rx')
            const ry = length(name === 'circle' ? 'r' : 'ry')
            if (rx <= 0 || ry <= 0) return null
            return points([{ x: length('cx'), y: length('cy') }], rx, ry)
        }
        if (name === 'rect') {
            const width = length('width')
            const height = length('height')
            if (width <= 0 || height <= 0) return null
            const rx = optional('rx') ?? length('ry')
            const ry = optional('ry') ?? length('rx')
            return points(
                ...SvgShapeBoundsResolver.#roundedRect(
                    { x: length('x'), y: length('y'), width, height },
                    Math.min(Math.max(rx, 0), width / 2),
                    Math.min(Math.max(ry, 0), height / 2)
                )
            )
        }
        if (name === 'path') {
            return {
                bounds: SvgPathBoundsResolver.resolve(
                    SvgTagAttributes.text(attributes, 'd'),
                    matrix
                ),
                rx: 0,
                ry: 0
            }
        }

        return points(
            SvgShapeBoundsResolver.#pointList(
                SvgTagAttributes.text(attributes, 'points')
            )
        )
    }

    /**
     * Describes a rectangle by the centers of its rounded corners.
     * @param {{ x: number, y: number, width: number, height: number }} rect Rectangle.
     * @param {number} rx Corner radius along x.
     * @param {number} ry Corner radius along y.
     * @returns {[{ x: number, y: number }[], number, number]}
     */
    static #roundedRect({ x, y, width, height }, rx, ry) {
        const corners = [x + rx, x + width - rx].flatMap((cornerX) =>
            [y + ry, y + height - ry].map((cornerY) => ({
                x: cornerX,
                y: cornerY
            }))
        )

        return [corners, rx, ry]
    }

    /**
     * Reads the points of a polygon or polyline.
     * @param {string | null} text Points attribute.
     * @returns {{ x: number, y: number }[]}
     */
    static #pointList(text) {
        const numbers = (
            String(text ?? '').match(
                /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi
            ) || []
        ).map(Number)
        const points = []
        for (let index = 0; index + 1 < numbers.length; index += 2) {
            points.push({ x: numbers[index], y: numbers[index + 1] })
        }

        return points
    }
}
