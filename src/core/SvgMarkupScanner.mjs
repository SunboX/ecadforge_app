const TAG_END = '>'
const NAME_END = /[\s/>]/

/**
 * Finds elements in SVG markup of any size.
 *
 * The drawing of a large board has tens of megabytes. A regular expression that
 * runs over a whole element keeps a way back for every character, and the engine
 * gives up after a few megabytes. This class only ever walks forward.
 */
export class SvgMarkupScanner {
    /**
     * Finds the next start tag of an element.
     * @param {string} markup SVG markup.
     * @param {string} name Element name.
     * @param {number} [from] Index to start at.
     * @returns {{ start: number, end: number, text: string } | null} Tag with the index behind it, or `null` without such a tag.
     */
    static startTag(markup, name, from = 0) {
        const opening = '<' + name
        let start = markup.indexOf(opening, from)
        while (start >= 0) {
            const nameEnd = start + opening.length
            if (NAME_END.test(markup.charAt(nameEnd))) {
                const end = SvgMarkupScanner.#tagEnd(markup, nameEnd)
                return end < 0
                    ? null
                    : { start, end, text: markup.slice(start, end) }
            }
            start = markup.indexOf(opening, nameEnd)
        }

        return null
    }

    /**
     * Finds the end of an element that may contain others of its name.
     * @param {string} markup SVG markup.
     * @param {string} name Element name.
     * @param {{ end: number, text: string }} tag Start tag of the element.
     * @returns {number} Index behind the element, or -1 when it is never closed.
     */
    static elementEnd(markup, name, tag) {
        const closing = '</' + name + '>'
        let depth = SvgMarkupScanner.#isEmpty(tag) ? 0 : 1
        let position = tag.end
        let inner = SvgMarkupScanner.startTag(markup, name, position)
        while (depth > 0) {
            const close = markup.indexOf(closing, position)
            if (close < 0) return -1
            if (inner && inner.start < close) {
                if (!SvgMarkupScanner.#isEmpty(inner)) depth += 1
                position = inner.end
                inner = SvgMarkupScanner.startTag(markup, name, position)
            } else {
                depth -= 1
                position = close + closing.length
            }
        }

        return position
    }

    /**
     * Replaces every start tag of an element.
     * @param {string} markup SVG markup.
     * @param {string} name Element name.
     * @param {(tag: string) => string} replace Returns the new tag.
     * @returns {string}
     */
    static replaceStartTags(markup, name, replace) {
        const parts = []
        let position = 0
        let tag = SvgMarkupScanner.startTag(markup, name)
        while (tag) {
            parts.push(markup.slice(position, tag.start), replace(tag.text))
            position = tag.end
            tag = SvgMarkupScanner.startTag(markup, name, position)
        }

        return parts.join('') + markup.slice(position)
    }

    /**
     * Removes elements of a name with their content. An element that is
     * never closed stays, because nothing tells where it ends.
     * @param {string} markup SVG markup.
     * @param {string} name Element name.
     * @param {(tag: string) => boolean} [matches] Chooses elements by their start tag, all without it.
     * @returns {string}
     */
    static removeElements(markup, name, matches = () => true) {
        const parts = []
        let position = 0
        let tag = SvgMarkupScanner.startTag(markup, name)
        while (tag) {
            let next = tag.end
            if (matches(tag.text)) {
                next = SvgMarkupScanner.elementEnd(markup, name, tag)
                if (next < 0) break
                parts.push(markup.slice(position, tag.start))
                position = next
            }
            tag = SvgMarkupScanner.startTag(markup, name, next)
        }

        return parts.join('') + markup.slice(position)
    }

    /**
     * Returns whether a start tag also ends its element.
     * @param {{ text: string }} tag Start tag.
     * @returns {boolean}
     */
    static #isEmpty(tag) {
        return tag.text.endsWith('/>')
    }

    /**
     * Finds the end of a tag. Attribute values are skipped as a whole, because
     * they may hold the end character, and stray quotes one by one.
     * @param {string} markup SVG markup.
     * @param {number} from Index behind the element name.
     * @returns {number} Index behind the tag, or -1 when it does not end.
     */
    static #tagEnd(markup, from) {
        for (let index = from; index < markup.length; index += 1) {
            const character = markup[index]
            if (character === TAG_END) return index + 1
            if (character !== '=') continue

            let quote = index + 1
            while (/\s/.test(markup.charAt(quote))) quote += 1
            if (markup[quote] !== '"' && markup[quote] !== "'") continue

            const close = markup.indexOf(markup[quote], quote + 1)
            if (close >= 0) index = close
        }

        return -1
    }
}
