/**
 * Presents rendered board markup as the drawing of a page.
 */
export class FakePcbDrawing {
    /**
     * Creates a node that answers like the drawing in the markup.
     * @param {string} markup SVG markup.
     * @returns {{ getAttribute: (name: string) => string | null, querySelector: (selector: string) => object | null }}
     */
    static node(markup) {
        const root =
            /<svg\b[^>]*\bclass="[^"]*\bpcb-svg\b[^>]*>/.exec(markup)?.[0] || ''

        return {
            getAttribute: (name) => FakePcbDrawing.#attribute(root, name),
            querySelector: (selector) => FakePcbDrawing.#group(markup, selector)
        }
    }

    /**
     * Lets a fake node of a test answer like the drawing in the markup, as
     * far as it does not hold a value of its own.
     * @template {{ getAttribute: (name: string) => string | null }} T
     * @param {T} node Fake node.
     * @param {string} markup SVG markup.
     * @returns {T}
     */
    static connect(node, markup) {
        const drawing = FakePcbDrawing.node(markup)
        const own = node.getAttribute.bind(node)

        node.getAttribute = (name) => own(name) ?? drawing.getAttribute(name)
        node.querySelector = drawing.querySelector
        return node
    }

    /**
     * Finds the first group for a list of selectors such as `g.name`.
     * @param {string} markup SVG markup.
     * @param {string} selector Selector list.
     * @returns {{ getAttribute: (name: string) => string | null } | null}
     */
    static #group(markup, selector) {
        const names = selector
            .split(',')
            .map((part) => /^\s*g\.([\w-]+)\s*$/.exec(part)?.[1])
            .filter(Boolean)
        const tag = names.length
            ? new RegExp(
                  '<g\\b[^>]*\\bclass="(?:[^"]*\\s)?(?:' +
                      names.join('|') +
                      ')(?:\\s[^"]*)?"[^>]*>'
              ).exec(markup)?.[0]
            : null

        return tag
            ? { getAttribute: (name) => FakePcbDrawing.#attribute(tag, name) }
            : null
    }

    /**
     * Reads an attribute of a tag.
     * @param {string} tag Opening tag.
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    static #attribute(tag, name) {
        return new RegExp('\\s' + name + '="([^"]*)"').exec(tag)?.[1] ?? null
    }
}
