// A rendered rectangle with its closing tag, if it has one.
const RECT_PATTERN = /<rect\b[^>]*>(?:<\/rect>)?/gi
// Pictures state two decimals or more. The rest covers binary fractions.
const ROUNDING_TOLERANCE = 0.005 + 1e-6

/**
 * Shared helpers for post-processing rendered schematic SVG markup.
 */
export class SchematicMarkupTools {
    /**
     * Finds the end of a rendered rectangle matching bounds. Pictures round
     * their numbers to different decimals, so the values are compared and not
     * their text.
     * @param {string} markup SVG markup.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Rectangle bounds.
     * @returns {number | null}
     */
    static findRectEndIndex(markup, bounds) {
        if (!SchematicMarkupTools.isValidBounds(bounds)) return null

        const numbers = [
            ['x', bounds.minX],
            ['y', bounds.minY],
            ['width', bounds.maxX - bounds.minX],
            ['height', bounds.maxY - bounds.minY]
        ]
        for (const match of String(markup).matchAll(RECT_PATTERN)) {
            const isMatch = numbers.every(([name, value]) =>
                SchematicMarkupTools.#statesNumber(match[0], name, value)
            )
            if (isMatch) return match.index + match[0].length
        }
        return null
    }

    /**
     * Finds the closing tag index for the first SVG group with a class.
     * @param {string} markup SVG markup.
     * @param {string} className Group class to locate.
     * @returns {number | null}
     */
    static findGroupEndIndex(markup, className) {
        const groupPattern = new RegExp(
            '<g\\b(?=[^>]*\\bclass="[^"]*\\b' + className + '\\b)[^>]*>',
            'i'
        )
        const groupMatch = String(markup).match(groupPattern)
        if (!groupMatch || groupMatch.index === undefined) return null

        const tagPattern = /<\/?g\b[^>]*\/?>/gi
        tagPattern.lastIndex = groupMatch.index + groupMatch[0].length
        let depth = 1
        let tagMatch = tagPattern.exec(markup)

        while (tagMatch) {
            const tag = tagMatch[0]
            if (tag.startsWith('</')) {
                depth -= 1
                if (depth === 0) return tagMatch.index
            } else if (!tag.endsWith('/>')) {
                depth += 1
            }
            tagMatch = tagPattern.exec(markup)
        }

        return null
    }

    /**
     * Formats an SVG number.
     * @param {number} value Numeric value.
     * @returns {string}
     */
    static formatNumber(value) {
        return Number.isFinite(value)
            ? Number(value.toFixed(3)).toString()
            : '0'
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }

    /**
     * Returns whether bounds are finite and usable.
     * @param {any} bounds Bounds candidate.
     * @returns {boolean}
     */
    static isValidBounds(bounds) {
        return (
            Number.isFinite(bounds?.minX) &&
            Number.isFinite(bounds?.minY) &&
            Number.isFinite(bounds?.maxX) &&
            Number.isFinite(bounds?.maxY) &&
            bounds.maxX >= bounds.minX &&
            bounds.maxY >= bounds.minY
        )
    }

    /**
     * Returns whether a tag states a number, apart from rounding.
     * @param {string} tag Opening tag.
     * @param {string} name Attribute name.
     * @param {number} value Number before it was rounded.
     * @returns {boolean}
     */
    static #statesNumber(tag, name, value) {
        const stated = tag.match(new RegExp('\\s' + name + '="([^"]+)"', 'i'))
        return (
            stated !== null &&
            Math.abs(Number(stated[1]) - value) <= ROUNDING_TOLERANCE
        )
    }
}
