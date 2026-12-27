import { FakeSelector } from './FakeSelector.mjs'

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
     * of the same name. Without both, the value of the parent counts, and also
     * where a rule says `inherit`.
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
     * Decides between all rules for an element and its attribute.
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
            const total = weight + (isImportant ? 1e6 : 0)
            if (total < heaviest) continue
            heaviest = total
            value = text
        }
        return value
    }

    /**
     * Reads the rules of a style sheet without conditions.
     * @param {string} sheet Style sheet.
     * @returns {{ selector: string, declarations: Map<string, [string, boolean]> }[]}
     */
    static #read(sheet) {
        const known = SvgPaint.#sheets.get(sheet)
        if (known) return known

        const text = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
        const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
            ([, selector, body]) => ({
                selector: selector.trim(),
                declarations: new Map(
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
            })
        )
        SvgPaint.#sheets.set(sheet, rules)
        return rules
    }
}
