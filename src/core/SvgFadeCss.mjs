/** Parts of these elements lie above each other, so they fade as a whole. */
const LAYERED_ELEMENTS = 'g, text'

/**
 * Writes rules that fade elements of an SVG drawing.
 *
 * A browser paints every element with an `opacity` on a surface of its own
 * first. For the thousands of shapes of a board, this takes many times as long
 * as painting the shapes. They fade through their colors instead.
 */
export class SvgFadeCss {
    /** Declarations that show elements without any fading. */
    static OPAQUE =
        'opacity: 1 !important; fill-opacity: 1 !important;' +
        ' stroke-opacity: 1 !important;'

    /**
     * Renders the rules for elements that match one of the selectors.
     * @param {string[]} selectors CSS selectors of the elements.
     * @param {number} opacity Opacity from 0 to 1.
     * @param {{ isImportant?: boolean, isWhole?: boolean }} [options] Whether the rules win over others, and whether shapes with own translucent colors fade as a whole, too.
     * @returns {string}
     */
    static render(selectors, opacity, options = {}) {
        const { isImportant = false, isWhole = false } = options
        const value = opacity + (isImportant ? ' !important;' : ';')
        // What cannot be seen is not painted at all.
        if (opacity === 0 || isWhole) {
            return selectors.join(', ') + ' { opacity: ' + value + ' }'
        }

        return (
            SvgFadeCss.#narrow(selectors, ':is(' + LAYERED_ELEMENTS + ')') +
            ' { opacity: ' +
            value +
            SvgFadeCss.#colors(1, isImportant) +
            ' }' +
            SvgFadeCss.#narrow(selectors, ':not(' + LAYERED_ELEMENTS + ')') +
            ' {' +
            SvgFadeCss.#colors(opacity, isImportant) +
            ' }'
        )
    }

    /**
     * Renders the opacity of the colors. It replaces the one that an element
     * has without fading.
     * @param {number} opacity Opacity from 0 to 1.
     * @param {boolean} isImportant Whether it wins over other rules.
     * @returns {string}
     */
    static #colors(opacity, isImportant) {
        const value = opacity + (isImportant ? ' !important;' : ';')
        return ' fill-opacity: ' + value + ' stroke-opacity: ' + value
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
