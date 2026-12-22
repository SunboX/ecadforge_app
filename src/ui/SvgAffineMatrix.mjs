/**
 * Calculates with the affine matrices behind SVG transform attributes.
 */
export class SvgAffineMatrix {
    /** @type {{ a: number, b: number, c: number, d: number, e: number, f: number }} */
    static IDENTITY = Object.freeze({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })

    /**
     * Parses a transform attribute.
     * @param {string | null | undefined} value Attribute value.
     * @returns {{ a: number, b: number, c: number, d: number, e: number, f: number } | null} Matrix, or null when a function is unknown or incomplete.
     */
    static parse(value) {
        let matrix = SvgAffineMatrix.IDENTITY
        for (const match of String(value ?? '').matchAll(
            /([a-zA-Z]+)\s*\(([^)]*)\)/g
        )) {
            const next = SvgAffineMatrix.#functionMatrix(
                match[1].toLowerCase(),
                SvgAffineMatrix.#numbers(match[2])
            )
            if (!next || !Object.values(next).every(Number.isFinite)) {
                return null
            }
            matrix = SvgAffineMatrix.multiply(matrix, next)
        }

        return matrix
    }

    /**
     * Multiplies two matrices, so that the right one is applied first.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} left Left matrix.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} right Right matrix.
     * @returns {{ a: number, b: number, c: number, d: number, e: number, f: number }}
     */
    static multiply(left, right) {
        return {
            a: left.a * right.a + left.c * right.b,
            b: left.b * right.a + left.d * right.b,
            c: left.a * right.c + left.c * right.d,
            d: left.b * right.c + left.d * right.d,
            e: left.a * right.e + left.c * right.f + left.e,
            f: left.b * right.e + left.d * right.f + left.f
        }
    }

    /**
     * Maps one point.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} matrix Matrix.
     * @param {{ x: number, y: number }} point Point.
     * @returns {{ x: number, y: number }}
     */
    static point(matrix, { x, y }) {
        return {
            x: matrix.a * x + matrix.c * y + matrix.e,
            y: matrix.b * x + matrix.d * y + matrix.f
        }
    }

    /**
     * Resolves how far a mapped ellipse reaches from its center.
     * @param {{ a: number, b: number, c: number, d: number, e: number, f: number }} matrix Matrix.
     * @param {number} rx Radius along x.
     * @param {number} ry Radius along y.
     * @returns {{ x: number, y: number }}
     */
    static ellipseExtent(matrix, rx, ry) {
        return {
            x: Math.hypot(matrix.a * rx, matrix.c * ry),
            y: Math.hypot(matrix.b * rx, matrix.d * ry)
        }
    }

    /**
     * Builds the matrix of one transform function.
     * @param {string} name Lowercase function name.
     * @param {number[]} values Function arguments.
     * @returns {{ a: number, b: number, c: number, d: number, e: number, f: number } | null}
     */
    static #functionMatrix(name, values) {
        if (name === 'matrix' && values.length === 6) {
            const [a, b, c, d, e, f] = values
            return { a, b, c, d, e, f }
        }
        if (!values.length) return null

        const [first, second] = values
        if (name === 'translate') {
            return {
                ...SvgAffineMatrix.IDENTITY,
                e: first,
                f: second ?? 0
            }
        }
        if (name === 'scale') {
            return { ...SvgAffineMatrix.IDENTITY, a: first, d: second ?? first }
        }
        if (name === 'rotate') {
            return SvgAffineMatrix.#rotation(first, second ?? 0, values[2] ?? 0)
        }
        if (name === 'skewx' || name === 'skewy') {
            const slope = Math.tan((first * Math.PI) / 180)
            return {
                ...SvgAffineMatrix.IDENTITY,
                [name === 'skewx' ? 'c' : 'b']: slope
            }
        }

        return null
    }

    /**
     * Builds a rotation around a point.
     * @param {number} degrees Angle in degrees.
     * @param {number} x Center x.
     * @param {number} y Center y.
     * @returns {{ a: number, b: number, c: number, d: number, e: number, f: number }}
     */
    static #rotation(degrees, x, y) {
        const radians = (degrees * Math.PI) / 180
        const cosine = Math.cos(radians)
        const sine = Math.sin(radians)

        return {
            a: cosine,
            b: sine,
            c: -sine,
            d: cosine,
            e: x - cosine * x + sine * y,
            f: y - sine * x - cosine * y
        }
    }

    /**
     * Reads the arguments of a transform function. Text that is no number
     * stays recognizable as such.
     * @param {string} text Argument text.
     * @returns {number[]}
     */
    static #numbers(text) {
        return String(text)
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(Number)
    }
}
