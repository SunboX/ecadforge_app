/**
 * A rendered board view in parts: the drawing, which stays the same in every
 * state of the view, and the small parts that follow the state.
 */
export class PcbViewMarkup {
    /** @type {{ [name: string]: string }} */
    #attributes

    /** @type {string} */
    #toolbar

    /** @type {import('./PcbBaseDrawing.mjs').PcbBaseDrawing} */
    #drawing

    /** @type {{ name: string, rules: string, attributes?: { [name: string]: string } }[]} */
    #styles

    /** @type {string} */
    #marks

    /** @type {string} */
    #tools

    /** @type {string} */
    #gate

    /**
     * @param {object} parts Parts of the view.
     * @param {{ [name: string]: string }} parts.attributes Attributes of the view's section.
     * @param {string} parts.toolbar Toolbar markup.
     * @param {import('./PcbBaseDrawing.mjs').PcbBaseDrawing} parts.drawing Unchanging drawing.
     * @param {{ name: string, rules: string, attributes?: { [name: string]: string } }[]} parts.styles Styles inside the SVG, in the order in which they apply.
     * @param {string} parts.marks SVG markup over the drawing.
     * @param {string} parts.tools HTML markup behind the drawing.
     * @param {string} parts.gate Markup of the interaction gate.
     */
    constructor({ attributes, toolbar, drawing, styles, marks, tools, gate }) {
        this.#attributes = attributes
        this.#toolbar = toolbar
        this.#drawing = drawing
        this.#styles = styles
        this.#marks = marks
        this.#tools = tools
        this.#gate = gate
    }

    /**
     * Returns the attributes of the view's section.
     * @returns {{ [name: string]: string }}
     */
    get attributes() {
        return this.#attributes
    }

    /**
     * Returns the toolbar markup.
     * @returns {string}
     */
    get toolbar() {
        return this.#toolbar
    }

    /**
     * Returns the unchanging drawing. Views of the same drawing share it.
     * @returns {import('./PcbBaseDrawing.mjs').PcbBaseDrawing}
     */
    get drawing() {
        return this.#drawing
    }

    /**
     * Returns the styles inside the SVG.
     * @returns {{ name: string, rules: string, attributes?: { [name: string]: string } }[]}
     */
    get styles() {
        return this.#styles
    }

    /**
     * Returns the SVG markup over the drawing.
     * @returns {string}
     */
    get marks() {
        return this.#marks
    }

    /**
     * Returns the HTML markup behind the drawing.
     * @returns {string}
     */
    get tools() {
        return this.#tools
    }

    /**
     * Returns the markup of the interaction gate.
     * @returns {string}
     */
    get gate() {
        return this.#gate
    }

    /**
     * Joins the parts to the markup of the whole view.
     * @returns {string}
     */
    toString() {
        const { markup, content } = this.#drawing
        const hasContent = content.end < markup.length

        return (
            '<section class="pcb-view"' +
            PcbViewMarkup.#attributeText(this.#attributes) +
            '>' +
            this.#toolbar +
            '<div class="pcb-view__content">' +
            markup.slice(0, content.start) +
            (hasContent
                ? this.#styles.map(PcbViewMarkup.#styleText).join('') +
                  markup.slice(content.start, content.end) +
                  this.#marks +
                  markup.slice(content.end)
                : '') +
            this.#tools +
            this.#gate +
            '</div>' +
            '</section>'
        )
    }

    /**
     * Renders one style element.
     * @param {{ name: string, rules: string, attributes?: { [name: string]: string } }} style Style part.
     * @returns {string}
     */
    static #styleText(style) {
        return (
            '<style class="' +
            style.name +
            '"' +
            PcbViewMarkup.#attributeText(style.attributes || {}) +
            '>' +
            PcbViewMarkup.#escapeHtml(style.rules) +
            '</style>'
        )
    }

    /**
     * Renders attributes of a tag.
     * @param {{ [name: string]: string }} attributes Attributes by name.
     * @returns {string}
     */
    static #attributeText(attributes) {
        return Object.entries(attributes)
            .map(
                ([name, value]) =>
                    ' ' + name + '="' + PcbViewMarkup.#escapeHtml(value) + '"'
            )
            .join('')
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
