const XML_ATTRIBUTE_NAME = /^[A-Za-z_][\w.:-]*$/u

// XML knows no way to write these characters, not even as a reference.
const FORBIDDEN_CHARACTERS =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\p{Surrogate}]/gu

/**
 * Writes drawings as XML. The page reads the markup of the renderers as HTML,
 * which forgives doubled attributes, stray quotes, and control characters. An
 * SVG file has to be well-formed XML, or no program opens it.
 */
export class SvgXmlWriter {
    /**
     * Writes one drawing as well-formed XML. A runtime without a document
     * parser only removes the characters that XML cannot hold.
     * @param {string} markup SVG markup.
     * @returns {string} XML, empty when the markup holds no drawing.
     */
    static write(markup) {
        const text = SvgXmlWriter.withoutForbiddenCharacters(markup)
        if (
            typeof globalThis.DOMParser === 'undefined' ||
            typeof globalThis.XMLSerializer === 'undefined'
        ) {
            return text
        }

        const svg = new DOMParser()
            .parseFromString(text, 'text/html')
            .querySelector('svg')
        if (!svg) return ''

        for (const element of [svg, ...svg.querySelectorAll('*')]) {
            for (const { name } of [...element.attributes]) {
                if (!XML_ATTRIBUTE_NAME.test(name)) {
                    element.removeAttribute(name)
                }
            }
        }

        // References to such characters became the characters themselves.
        return SvgXmlWriter.withoutForbiddenCharacters(
            new XMLSerializer().serializeToString(svg)
        )
    }

    /**
     * Removes the characters that XML cannot hold.
     * @param {string} text Text or markup.
     * @returns {string}
     */
    static withoutForbiddenCharacters(text) {
        return String(text || '').replace(FORBIDDEN_CHARACTERS, '')
    }
}
