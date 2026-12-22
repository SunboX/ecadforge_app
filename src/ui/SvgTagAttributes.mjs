/**
 * Reads attributes from the text of rendered SVG start tags.
 */
export class SvgTagAttributes {
    /** @type {Map<string, RegExp>} */
    static #patterns = new Map()

    /**
     * Reads one attribute. Only the whole name counts: `width` is neither
     * `stroke-width` nor `data-width`.
     * @param {string} tag Start tag or its attribute text.
     * @param {string} name Attribute name.
     * @returns {string | null} Attribute text, or null when the tag has none.
     */
    static text(tag, name) {
        let pattern = SvgTagAttributes.#patterns.get(name)
        if (!pattern) {
            pattern = new RegExp(
                '(?:^|\\s)' +
                    String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
                    '="([^"]*)"'
            )
            SvgTagAttributes.#patterns.set(name, pattern)
        }

        return pattern.exec(String(tag ?? ''))?.[1] ?? null
    }

    /**
     * Reads one numeric attribute.
     * @param {string} tag Start tag or its attribute text.
     * @param {string} name Attribute name.
     * @returns {number | null} Number, or null when there is no finite one.
     */
    static number(tag, name) {
        const text = SvgTagAttributes.text(tag, name)
        if (text === null || !text.trim()) return null
        const number = Number(text)

        return Number.isFinite(number) ? number : null
    }
}
