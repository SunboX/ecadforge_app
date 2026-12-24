const TAG_NAME = /^<[a-zA-Z][a-zA-Z0-9:-]*/

/**
 * Adds attributes to elements of rendered drawings. The search for the start
 * of an attribute passes megabytes of markup many times faster than an
 * expression that tries every element. Values are escaped, so that neither a
 * quotation mark nor an angle bracket can stand inside of them.
 */
export class SvgElementEditor {
    /**
     * Adds an attribute to all elements that hold a certain other one.
     * @param {string} markup SVG markup.
     * @param {string} source Name of the attribute that the elements hold.
     * @param {string} name Name of the added attribute. Elements that hold it already stay as they are.
     * @param {(value: string) => string | null | undefined} resolve Returns the added value for the held one, both escaped, or nothing for elements to leave out.
     * @returns {string}
     */
    static addAttribute(markup, source, name, resolve) {
        const text = String(markup)
        const start = ` ${source}="`
        const parts = []
        let written = 0
        let found = text.indexOf(start)
        while (found >= 0) {
            const valueStart = found + start.length
            const value = text.slice(valueStart, text.indexOf('"', valueStart))
            const tagStart = text.lastIndexOf('<', found)
            const tagEnd = text.indexOf('>', found) + 1
            const tag = text.slice(tagStart, tagEnd)
            const added =
                value && !tag.includes(` ${name}="`) ? resolve(value) : null
            if (added) {
                const nameEnd = tagStart + TAG_NAME.exec(tag)[0].length
                parts.push(text.slice(written, nameEnd), ` ${name}="${added}"`)
                written = nameEnd
            }
            found = text.indexOf(start, tagEnd)
        }
        return parts.length ? parts.join('') + text.slice(written) : text
    }

    /**
     * Returns the text of an escaped attribute value.
     * @param {string} value Escaped value.
     * @returns {string}
     */
    static unescape(value) {
        return value.includes('&')
            ? value
                  .replaceAll('&#39;', "'")
                  .replaceAll('&quot;', '"')
                  .replaceAll('&gt;', '>')
                  .replaceAll('&lt;', '<')
                  .replaceAll('&amp;', '&')
            : value
    }
}
