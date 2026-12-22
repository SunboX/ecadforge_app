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
     * Removes every element of a name with its content. An element that is
     * never closed stays, because nothing tells where it ends.
     * @param {string} markup SVG markup.
     * @param {string} name Name of elements that do not contain each other.
     * @returns {string}
     */
    static removeElements(markup, name) {
        const closing = '</' + name + '>'
        const parts = []
        let position = 0
        let tag = SvgMarkupScanner.startTag(markup, name)
        while (tag) {
            let end = tag.end
            if (!tag.text.endsWith('/>')) {
                const close = markup.indexOf(closing, tag.end)
                if (close < 0) break
                end = close + closing.length
            }
            parts.push(markup.slice(position, tag.start))
            position = end
            tag = SvgMarkupScanner.startTag(markup, name, position)
        }

        return parts.join('') + markup.slice(position)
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
