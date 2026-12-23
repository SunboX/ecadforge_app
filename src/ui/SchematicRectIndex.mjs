import { SchematicMarkupTools } from './SchematicMarkupTools.mjs'

// A rendered rectangle with its closing tag, if it has one.
const RECT_PATTERN = /<rect\b[^>]*>(?:<\/rect>)?/gi
const NUMBER_PATTERN = /\s(x|y|width|height)="([^"]+)"/gi
// Pictures state two decimals or more. The rest covers binary fractions.
const ROUNDING_TOLERANCE = 0.005 + 1e-6

/**
 * Finds the rectangles of a rendered sheet by their place. Pictures round
 * their numbers to different decimals, so the values are compared and not
 * their text.
 */
export class SchematicRectIndex {
    /** @type {{ end: number, x: number, y: number, width: number, height: number }[]} */
    #rects

    /**
     * @param {string} markup SVG markup.
     * @param {number} [start] Place at which the search begins.
     */
    constructor(markup, start = 0) {
        this.#rects = []
        const matches = String(markup).slice(start).matchAll(RECT_PATTERN)
        for (const match of matches) {
            const rect = { end: start + match.index + match[0].length }
            for (const [, name, value] of match[0].matchAll(NUMBER_PATTERN)) {
                rect[name.toLowerCase()] ??= Number(value)
            }
            this.#rects.push(rect)
        }
    }

    /**
     * Finds the first rectangle that fills bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Bounds in the coordinates of the drawing.
     * @returns {{ index: number, end: number, x: number, y: number } | null} Number of the rectangle, the place behind it, and its corner.
     */
    find(bounds) {
        if (!SchematicMarkupTools.isValidBounds(bounds)) return null

        const index = this.#rects.findIndex(
            (rect) =>
                SchematicRectIndex.#isSame(rect.x, bounds.minX) &&
                SchematicRectIndex.#isSame(rect.y, bounds.minY) &&
                SchematicRectIndex.#isSame(
                    rect.width,
                    bounds.maxX - bounds.minX
                ) &&
                SchematicRectIndex.#isSame(
                    rect.height,
                    bounds.maxY - bounds.minY
                )
        )
        if (index < 0) return null

        const { end, x, y } = this.#rects[index]
        return { index, end, x, y }
    }

    /**
     * Compares a stated number with the exact one.
     * @param {number | undefined} stated Number in the markup.
     * @param {number} value Number before it was rounded.
     * @returns {boolean}
     */
    static #isSame(stated, value) {
        return Math.abs(stated - value) <= ROUNDING_TOLERANCE
    }
}
