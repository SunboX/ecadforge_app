/**
 * Shared helpers for post-processing rendered schematic SVG markup.
 */
export class SchematicMarkupTools {
    /**
     * Finds the opening tag of the first SVG group with a class.
     * @param {string} markup SVG markup.
     * @param {string} className Group class to locate.
     * @returns {RegExpExecArray | null}
     */
    static findGroup(markup, className) {
        return new RegExp(
            '<g\\b(?=[^>]*\\bclass="[^"]*\\b' + className + '\\b)[^>]*>',
            'i'
        ).exec(markup)
    }

    /**
     * Finds the closing tag index for the first SVG group with a class.
     * @param {string} markup SVG markup.
     * @param {string} className Group class to locate.
     * @returns {number | null}
     */
    static findGroupEndIndex(markup, className) {
        const groupMatch = this.findGroup(markup, className)
        if (!groupMatch) return null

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
}
