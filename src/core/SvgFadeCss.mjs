/** Parts of these elements lie above each other, so they fade as a whole. */
const LAYERED_ELEMENTS = 'g, text'

/** Opacity of the area and of the line of a shape. */
const COLOR_PROPERTIES = ['fill-opacity', 'stroke-opacity']

/**
 * Writes rules that fade elements of an SVG drawing.
 *
 * A browser paints every element with an `opacity` on a surface of its own
 * first. For the thousands of shapes of a board, this takes many times as long
 * as painting the shapes. They fade through their colors instead.
 */
export class SvgFadeCss {
    /** Declarations that show elements without any fading. */
    static OPAQUE = SvgFadeCss.declarations(
        ['opacity', ...COLOR_PROPERTIES],
        1,
        { isImportant: true }
    )

    /**
     * Variable that holds the opacity of an element without any fading. The
     * style sheet of the page states it for the shapes of a drawing.
     */
    static OWN_OPACITY = '--pcb-own-opacity'

    /**
     * Renders the rules for elements that match one of the selectors.
     * @param {string[]} selectors CSS selectors of the elements.
     * @param {number} opacity Opacity from 0 to 1.
     * @param {{ isImportant?: boolean, isWhole?: boolean, isShare?: boolean }} [options] Whether the rules win over others, whether shapes with own translucent colors fade as a whole, too, and whether the opacity is a share of the own one of an element instead of replacing it.
     * @returns {string}
     */
    static render(selectors, opacity, options = {}) {
        // What cannot be seen is not painted at all.
        if (opacity === 0 || options.isWhole) {
            return `${selectors.join(', ')} { ${SvgFadeCss.declarations(['opacity'], opacity, options)} }`
        }

        const { isImportant } = options
        const whole = SvgFadeCss.declarations(['opacity'], opacity, {
            isImportant
        })
        const colors = (value) =>
            SvgFadeCss.declarations(COLOR_PROPERTIES, value, options)
        return (
            SvgFadeCss.#narrow(selectors, ':is(' + LAYERED_ELEMENTS + ')') +
            ` { ${whole} ${colors(1)} }` +
            SvgFadeCss.#narrow(selectors, ':not(' + LAYERED_ELEMENTS + ')') +
            ` { ${colors(opacity)} }`
        )
    }

    /**
     * Renders declarations of an opacity. For a share of the own opacity of an
     * element, the plain values stand in front. They are for programs that open
     * an exported drawing and do not know variables.
     * @param {string[]} properties CSS properties.
     * @param {number} opacity Opacity from 0 to 1.
     * @param {{ isImportant?: boolean, isShare?: boolean }} [options] Whether they win over other rules, and whether the opacity is a share of the own one.
     * @returns {string}
     */
    static declarations(properties, opacity, options = {}) {
        const { isImportant = false, isShare = false } = options
        const values = [opacity]
        if (isShare && opacity) {
            values.push(`calc(${opacity} * var(${SvgFadeCss.OWN_OPACITY}, 1))`)
        }

        return values
            .flatMap((value) =>
                properties.map(
                    (property) =>
                        `${property}: ${value}${isImportant ? ' !important' : ''};`
                )
            )
            .join(' ')
    }

    /**
     * Adds a condition to the last element of every selector.
     * @param {string[]} selectors CSS selectors.
     * @param {string} condition Condition as a pseudo-class.
     * @returns {string}
     */
    static #narrow(selectors, condition) {
        return selectors.map((selector) => selector + condition).join(', ')
    }
}
