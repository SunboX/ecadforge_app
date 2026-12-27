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
    static OPAQUE = SvgFadeCss.#declarations(
        ['opacity', ...COLOR_PROPERTIES],
        1,
        true
    )

    /**
     * Variable that holds the opacity of an element without any fading. The
     * style sheet of the page states it for the shapes of a drawing.
     */
    static OWN_OPACITY = '--pcb-own-opacity'

    /**
     * Renders the rules for elements that match one of the selectors.
     * @param {string[]} selectors CSS selectors of the elements.
     * @param {number} opacity Opacity above 0 and up to 1.
     * @returns {string}
     */
    static render(selectors, opacity) {
        const whole = SvgFadeCss.#declarations(['opacity'], opacity)
        const colors = (value) =>
            SvgFadeCss.#declarations(COLOR_PROPERTIES, value)
        return (
            SvgFadeCss.#narrow(selectors, ':is(' + LAYERED_ELEMENTS + ')') +
            ` { ${whole} ${colors(1)} }` +
            SvgFadeCss.#narrow(selectors, ':not(' + LAYERED_ELEMENTS + ')') +
            ` { ${colors(opacity)} }`
        )
    }

    /**
     * Renders declarations that win over others and weaken an element as a
     * whole.
     * @param {number} opacity Opacity from 0 to 1.
     * @returns {string}
     */
    static whole(opacity) {
        return SvgFadeCss.#declarations(['opacity'], opacity, true)
    }

    /**
     * Renders declarations that win over others and leave a share of the
     * opacity that the colors of an element have by themselves.
     * @param {number} share Share from 0 to 1.
     * @returns {string}
     */
    static shareOfColors(share) {
        return SvgFadeCss.#shares(COLOR_PROPERTIES, share)
    }

    /**
     * Renders declarations that win over others and leave a share of the
     * opacity that an element has as a whole.
     * @param {number} share Share from 0 to 1.
     * @returns {string}
     */
    static shareOfWhole(share) {
        return (
            SvgFadeCss.#shares(['opacity'], share) +
            ' ' +
            SvgFadeCss.#declarations(COLOR_PROPERTIES, 1, true)
        )
    }

    /**
     * Renders declarations of a share. The plain values stand in front. They
     * are for programs that open an exported drawing and do not know variables.
     * @param {string[]} properties CSS properties.
     * @param {number} share Share from 0 to 1.
     * @returns {string}
     */
    static #shares(properties, share) {
        return [share, `calc(${share} * var(${SvgFadeCss.OWN_OPACITY}, 1))`]
            .map((value) => SvgFadeCss.#declarations(properties, value, true))
            .join(' ')
    }

    /**
     * Renders declarations with one value.
     * @param {string[]} properties CSS properties.
     * @param {number | string} value Value of all of them.
     * @param {boolean} [isImportant] Whether they win over other rules.
     * @returns {string}
     */
    static #declarations(properties, value, isImportant = false) {
        const end = isImportant ? ' !important;' : ';'
        return properties
            .map((property) => `${property}: ${value}${end}`)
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
