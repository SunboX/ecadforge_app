/**
 * @typedef {[number, number, number, number, number, number]} Matrix Affine matrix in the order of the SVG `matrix()` function.
 */

/**
 * Reads and combines the transforms of SVG drawings.
 */
export class SvgTransformMatrix {
    /** @type {Matrix} */
    static IDENTITY = [1, 0, 0, 1, 0, 0]

    /**
     * Reads the transform of the group that holds a whole drawing.
     * @param {string} markup SVG markup.
     * @param {string} className Class of the group.
     * @returns {Matrix | null} Matrix, or `null` without such a group.
     */
    static ofGroup(markup, className) {
        const tag = new RegExp(
            '<g\\b[^>]*?\\sclass="(?:[^"]*\\s)?' +
                className +
                '(?:\\s[^"]*)?"[^>]*>',
            'u'
        ).exec(markup)?.[0]

        return tag
            ? SvgTransformMatrix.parse(/\stransform="([^"]*)"/u.exec(tag)?.[1])
            : null
    }

    /**
     * Reads a `transform` attribute.
     * @param {string | null | undefined} list Transform functions.
     * @returns {Matrix}
     */
    static parse(list) {
        return [
            ...String(list || '').matchAll(/([a-z]+)\s*\(([^)]*)\)/giu)
        ].reduce(
            (matrix, [, name, values]) =>
                SvgTransformMatrix.multiply(
                    matrix,
                    SvgTransformMatrix.#transform(
                        name,
                        values
                            .split(/[\s,]+/u)
                            .filter(Boolean)
                            .map(Number)
                    )
                ),
            SvgTransformMatrix.IDENTITY
        )
    }

    /**
     * Resolves the matrix of one SVG transform function.
     * @param {string} name Function name.
     * @param {number[]} values Arguments.
     * @returns {Matrix}
     */
    static #transform(name, values) {
        if (name === 'translate') {
            return [1, 0, 0, 1, values[0] || 0, values[1] || 0]
        }
        if (name === 'scale') {
            return [values[0], 0, 0, values[1] ?? values[0], 0, 0]
        }
        if (name === 'matrix' && values.length === 6) {
            return /** @type {Matrix} */ (values)
        }
        if (name === 'rotate') {
            const angle = ((values[0] || 0) * Math.PI) / 180
            const [x, y] = [values[1] || 0, values[2] || 0]
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
            return [
                cos,
                sin,
                -sin,
                cos,
                x - cos * x + sin * y,
                y - sin * x - cos * y
            ]
        }

        return SvgTransformMatrix.IDENTITY
    }

    /**
     * Multiplies two matrices. The second one is applied first.
     * @param {Matrix} left Outer matrix.
     * @param {Matrix} right Inner matrix.
     * @returns {Matrix}
     */
    static multiply(left, right) {
        return [
            left[0] * right[0] + left[2] * right[1],
            left[1] * right[0] + left[3] * right[1],
            left[0] * right[2] + left[2] * right[3],
            left[1] * right[2] + left[3] * right[3],
            left[0] * right[4] + left[2] * right[5] + left[4],
            left[1] * right[4] + left[3] * right[5] + left[5]
        ]
    }

    /**
     * Inverts a matrix.
     * @param {Matrix} matrix Matrix.
     * @returns {Matrix | null} Inverse matrix, or `null` when there is none.
     */
    static invert([a, b, c, d, e, f]) {
        const determinant = a * d - b * c
        if (!Number.isFinite(determinant) || determinant === 0) return null

        return [
            d / determinant,
            -b / determinant,
            -c / determinant,
            a / determinant,
            (c * f - d * e) / determinant,
            (b * e - a * f) / determinant
        ]
    }
}
