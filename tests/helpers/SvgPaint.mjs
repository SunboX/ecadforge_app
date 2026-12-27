import { FakeSelector } from './FakeSelector.mjs'

/** More than the selector of any rule weighs. */
const IMPORTANT = 1e6

/**
 * Tells how the shapes of a drawing look. It decides between the rules of the
 * page and those of the drawing itself like a browser. Each instance shows one
 * state of the drawing.
 */
export class SvgPaint {
    /**
     * Rules by the text of their style sheet. A test looks at many states of a
     * drawing in the same page.
     * @type {Map<string, { selector: string, declarations: Map<string, [string, boolean]> }[]>}
     */
    static #sheets = new Map()

    #rules
    /** Own values by element and property, since shapes share their parents. */
    #values = new WeakMap()

    /**
     * @param {string} sheet Style sheet of the page.
     * @param {any} drawing Fake element of the drawing.
     */
    constructor(sheet, drawing) {
        const own = drawing
            .querySelectorAll('style')
            .map((style) => style.textContent)
        this.#rules = [sheet, ...own].flatMap((text) => SvgPaint.#read(text))
    }

    /**
     * Returns what a property is for an element. Rules win over the attribute
     * of the same name, and the style of the element wins over rules. Without
     * all of them, the value of the parent counts, and also where a rule says
     * `inherit`.
     * @param {any} element Fake element.
     * @param {string} property Property that children inherit, such as `fill`.
     * @returns {string | undefined}
     */
    value(element, property) {
        const own = this.own(element, property)
        if (own !== undefined && own !== 'inherit') return own
        const { parentElement } = element
        return parentElement ? this.value(parentElement, property) : undefined
    }

    /**
     * Returns what a property is for an element itself.
     * @param {any} element Fake element.
     * @param {string} property Property such as `opacity`.
     * @returns {string | undefined}
     */
    own(element, property) {
        if (!this.#values.has(element)) this.#values.set(element, new Map())
        const values = this.#values.get(element)
        if (!values.has(property)) {
            values.set(property, this.#decide(element, property))
        }
        return values.get(property)
    }

    /**
     * Decides between all rules for an element, its style, and its attribute.
     * @param {any} element Fake element.
     * @param {string} property Property.
     * @returns {string | undefined}
     */
    #decide(element, property) {
        let value = element.getAttribute(property) ?? undefined
        let heaviest = 0
        for (const { selector, declarations } of this.#rules) {
            if (!declarations.has(property)) continue
            const [text, isImportant] = declarations.get(property)
            const weight = FakeSelector.weight(element, selector)
            if (weight < 0) continue
            // An important rule wins over all others, however they are written.
            const total = weight + (isImportant ? IMPORTANT : 0)
            if (total < heaviest) continue
            heaviest = total
            value = text
        }

        // The style of the element itself loses against important rules only.
        const [text, isImportant] =
            SvgPaint.#declarations(element.getAttribute('style') || '').get(
                property
            ) || []
        return text !== undefined && (isImportant || heaviest < IMPORTANT)
            ? text
            : value
    }

    /**
     * Reads the rules of a style sheet without conditions. What describes a font
     * is no rule for an element.
     * @param {string} sheet Style sheet.
     * @returns {{ selector: string, declarations: Map<string, [string, boolean]> }[]}
     */
    static #read(sheet) {
        const known = SvgPaint.#sheets.get(sheet)
        if (known) return known

        const text = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
        const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
            .filter(([, selector]) => !/^\s*@/.test(selector))
            .map(([, selector, body]) => ({
                selector: selector.trim(),
                declarations: SvgPaint.#declarations(body)
            }))
        SvgPaint.#sheets.set(sheet, rules)
        return rules
    }

    /**
     * Reads what a rule or the style of an element states.
     * @param {string} body Declarations.
     * @returns {Map<string, [string, boolean]>} Value and whether it is important, by the name of the property.
     */
    static #declarations(body) {
        return new Map(
            body
                .split(';')
                .map((row) => /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(row))
                .filter(Boolean)
                .map(([, name, value]) => [
                    name,
                    [
                        value.replace(/\s*!important\s*$/, '').trim(),
                        /!important\s*$/.test(value)
                    ]
                ])
        )
    }
}
