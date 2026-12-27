const TAG = /<(\/?)([a-z][\w-]*)((?:=\s*"[^"]*"|[^>])*?)(\/?)>/giu

/**
 * Reads where the shapes of an SVG picture lie, with the transforms of all
 * groups around them.
 */
export class SvgPictureReader {
    /**
     * Lists the elements that match, with the matrix that leads from their own
     * coordinates to the picture, and the text right behind their tag.
     * @param {string} markup SVG markup.
     * @param {(attributes: Record<string, string>, tagName: string) => boolean} matches Element filter.
     * @returns {{ tagName: string, attributes: Record<string, string>, matrix: number[], text: string }[]}
     */
    static elements(markup, matches) {
        const stack = [[1, 0, 0, 1, 0, 0]]
        const found = []

        for (const tag of markup.matchAll(TAG)) {
            const [, isEnd, tagName, text, isEmpty] = tag
            if (isEnd) {
                stack.pop()
                continue
            }
            const attributes = Object.fromEntries(
                [...text.matchAll(/([\w:-]+)="([^"]*)"/gu)].map((match) =>
                    match.slice(1)
                )
            )
            const matrix = SvgPictureReader.#transforms(
                attributes.transform || ''
            ).reduce(SvgPictureReader.#multiply, stack.at(-1))
            if (matches(attributes, tagName)) {
                const end = tag.index + tag[0].length
                found.push({
                    tagName,
                    attributes,
                    matrix,
                    text: markup.slice(end, markup.indexOf('<', end))
                })
            }
            if (!isEmpty) stack.push(matrix)
        }

        return found
    }

    /**
     * Lists the centers of all pads of a picture.
     * @param {string} markup SVG markup.
     * @param {(value: number) => number} [round] Rounding of the coordinates.
     * @returns {string[]} Different centers as `x y`, sorted.
     */
    static padCenters(markup, round = Math.round) {
        const pads = SvgPictureReader.elements(
            markup,
            (attributes, tagName) =>
                ['rect', 'circle'].includes(tagName) &&
                /(?:^|\s)pcb-pad(?:__ring)?(?:\s|$)/u.test(
                    attributes.class || ''
                )
        )
        const centers = pads.map(({ tagName, attributes, matrix }) => {
            const value = (name) => Number(attributes[name] || 0)
            return SvgPictureReader.at(
                matrix,
                tagName === 'circle'
                    ? [value('cx'), value('cy')]
                    : [
                          value('x') + value('width') / 2,
                          value('y') + value('height') / 2
                      ]
            )
                .map((coordinate) => round(coordinate) || 0)
                .join(' ')
        })

        return [...new Set(centers)].sort()
    }

    /**
     * Places one point.
     * @param {number[]} matrix Matrix.
     * @param {number[]} point Point.
     * @returns {number[]}
     */
    static at([a, b, c, d, e, f], [x, y]) {
        return [a * x + c * y + e, b * x + d * y + f]
    }

    /**
     * Reads a transform list.
     * @param {string} text Transform attribute.
     * @returns {number[][]}
     */
    static #transforms(text) {
        return [...text.matchAll(/(\w+)\(([^)]*)\)/gu)].map(
            ([, name, list]) => {
                const [a = 0, b, c, ...rest] = list
                    .trim()
                    .split(/[\s,]+/u)
                    .map(Number)
                if (name === 'matrix') return [a, b, c, ...rest]
                if (name === 'translate') return [1, 0, 0, 1, a, b || 0]
                if (name === 'scale') return [a, 0, 0, b ?? a, 0, 0]

                const [cos, sin] = [a, a].map((angle, index) =>
                    Math[index ? 'sin' : 'cos']((angle * Math.PI) / 180)
                )
                const [x, y] = [b || 0, c || 0]
                return [
                    cos,
                    sin,
                    -sin,
                    cos,
                    x - cos * x + sin * y,
                    y - sin * x - cos * y
                ]
            }
        )
    }

    /**
     * Multiplies two matrices.
     * @param {number[]} p Outer matrix.
     * @param {number[]} q Inner matrix.
     * @returns {number[]}
     */
    static #multiply(p, q) {
        return [
            p[0] * q[0] + p[2] * q[1],
            p[1] * q[0] + p[3] * q[1],
            p[0] * q[2] + p[2] * q[3],
            p[1] * q[2] + p[3] * q[3],
            p[0] * q[4] + p[2] * q[5] + p[4],
            p[1] * q[4] + p[3] * q[5] + p[5]
        ]
    }
}
