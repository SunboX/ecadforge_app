import { FakeSelector } from './FakeSelector.mjs'

/**
 * Tells how the shapes of a drawing look. It decides between the rules of the
 * page and those of the drawing itself like a browser.
 */
export class SvgPaint {
    #rules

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
        const text = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
        return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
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
    }
}
