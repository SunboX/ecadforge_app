import { SvgFadeCss } from './SvgFadeCss.mjs'

/**
 * Selectors by the marks that drawings of KiCad and Altium boards carry: the
 * side of the part, and what the layer is for, each library in words of its
 * own. Texts have a class instead. KiCad draws them as groups of lines, and the
 * labels of CircuitJSON, which have the same class, are none.
 */
const MARK_SELECTORS = {
    'components-top': ["[data-component-side='top']"],
    'components-bottom': ["[data-component-side='bottom']"],
    keepouts: ["[data-layer-role='keepout']"],
    'footprint-text': ['.pcb-text', '.pcb-label:where(g)'],
    'solder-mask': [
        "[data-layer-role='solder-mask']",
        "[data-layer-role='mask']"
    ],
    'solder-paste': ["[data-layer-role='paste']"],
    silkscreen: [
        "[data-layer-role='silkscreen']",
        "[data-layer-role='overlay']"
    ],
    fabrication: [
        "[data-layer-role='mechanical']",
        "[data-layer-role='assembly']",
        "[data-layer-role='documentation']"
    ]
}

/** Limits a class to the objects that a further slider may reach as well. */
const MARKED = ':where([data-component-side], [data-layer-role])'

/**
 * Groups whose shapes lie above each other, so they fade as a whole. The lines
 * of a KiCad text lie side by side and take over the colors of their group. A
 * board has thousands of them, and fading through colors is much faster.
 */
const LAYERED_GROUPS = 'g:not(.pcb-label)'

/**
 * Writes the rules that fade marked objects of a drawing. One object can follow
 * several sliders: a line of the silkscreen that belongs to a part follows the
 * slider of the silkscreen and that of the parts. The lowest one counts, in
 * whatever order they were moved.
 */
export class PcbMarkedObjectCss {
    /**
     * Renders the rules for all lowered sliders. They have the same weight, so
     * the last one counts.
     * @param {{ key: string, opacity: number }[]} entries Opacity from 0 to 1 by object category.
     * @param {{ [objectKey: string]: string[] }} classSelectors Selectors of the categories by the classes of the shapes.
     * @returns {string}
     */
    static render(entries, classSelectors) {
        return [...entries]
            .sort((first, second) => second.opacity - first.opacity)
            .map(({ key, opacity }) => {
                const selectors = [
                    ...(MARK_SELECTORS[key] || []),
                    ...(classSelectors[key] || []).map(
                        (selector) => selector + MARKED
                    )
                ]
                return selectors.length
                    ? PcbMarkedObjectCss.#rules(selectors, opacity)
                    : ''
            })
            .join('')
    }

    /**
     * Renders the rules for the objects of one slider. Each of them states all
     * values, so that none of an earlier rule stays.
     * @param {string[]} selectors CSS selectors.
     * @param {number} opacity Opacity from 0 to 1.
     * @returns {string}
     */
    static #rules(selectors, opacity) {
        // What cannot be seen is not painted at all.
        const shape = opacity ? [1, opacity] : [0, 0]

        return (
            PcbMarkedObjectCss.#rule(selectors, ':is(' + LAYERED_GROUPS + ')', [
                opacity,
                1
            ]) +
            PcbMarkedObjectCss.#rule(
                selectors,
                ':not(' + LAYERED_GROUPS + ')',
                shape
            )
        )
    }

    /**
     * Renders one rule that wins over the styles of the page.
     * @param {string[]} selectors CSS selectors.
     * @param {string} condition Condition for the last element of each selector.
     * @param {[number, number]} values Opacity of the element and of its colors.
     * @returns {string}
     */
    static #rule(selectors, condition, [opacity, colors]) {
        const isImportant = true
        return (
            selectors
                .map((selector) => '.pcb-svg ' + selector + condition)
                .join(', ') +
            ' { ' +
            SvgFadeCss.declarations(['opacity'], opacity, { isImportant }) +
            ' ' +
            SvgFadeCss.declarations(
                ['fill-opacity', 'stroke-opacity'],
                colors,
                {
                    isImportant,
                    isShare: true
                }
            ) +
            ' }'
        )
    }
}
