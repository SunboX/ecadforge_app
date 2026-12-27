import { PcbObjectSelectors } from './PcbObjectSelectors.mjs'
import { PcbObjectVisibilityModel } from './PcbObjectVisibilityModel.mjs'
import { SvgFadeCss } from './SvgFadeCss.mjs'

/**
 * Elements whose parts lie above each other, so they fade as a whole. The texts
 * of Altium boards have no line around their letters, and KiCad draws a text as
 * a group of lines side by side. A board has thousands of them, and fading
 * through colors is much faster.
 */
const LAYERED = ':where(g:not(.pcb-label), text:not(.pcb-text))'

/** Sliders of objects that some drawings show as a group with a hole in it. */
const DRILLED = ['components-top', 'components-bottom', 'vias', 'pads']

/**
 * Renders SVG-local CSS for PCB object opacity categories.
 *
 * One object can belong to several categories: a line of the silkscreen that
 * belongs to a part follows the slider of the silkscreen and that of the parts.
 * The lowest slider counts. All rules weigh the same and each of them states
 * all values, so the last one wins, and that is the one of the lowest slider.
 * Only a hole can lie in a group that fades by itself, and its rules for that
 * case follow after all others.
 */
export class PcbObjectOpacityCssRenderer {
    /**
     * Renders SVG-local CSS rules for object opacity categories.
     * @param {string[]} hiddenObjectKeys Hidden object category keys.
     * @param {{ [objectKey: string]: number }} objectOpacities Object opacity map.
     * @returns {string}
     */
    static render(hiddenObjectKeys = [], objectOpacities = {}) {
        return PcbObjectOpacityCssRenderer.#rules(
            PcbObjectVisibilityModel.resolveOpacityEntries(
                hiddenObjectKeys,
                objectOpacities
            )
        )
    }

    /**
     * Renders the rules while sliders move. They lie above those of the stored
     * values, so a slider that is back at 100 percent still needs its own. An
     * object that follows several sliders needs the values of all of them.
     * @param {string[]} hiddenObjectKeys Object categories that the move hides.
     * @param {{ [objectKey: string]: number }} objectOpacities Percentages of the moving sliders.
     * @param {{ [objectKey: string]: number }} [otherOpacities] Percentages of the other sliders.
     * @returns {string}
     */
    static renderPreview(
        hiddenObjectKeys,
        objectOpacities,
        otherOpacities = {}
    ) {
        const lowered = PcbObjectVisibilityModel.resolveOpacityEntries(
            hiddenObjectKeys,
            { ...otherOpacities, ...objectOpacities }
        )
        const full = PcbObjectVisibilityModel.filterSupportedKeys(
            Object.keys(objectOpacities)
        )
            .filter((key) => !lowered.some((entry) => entry.key === key))
            .map((key) => ({ key, opacity: 1 }))
        return PcbObjectOpacityCssRenderer.#rules([...full, ...lowered])
    }

    /**
     * Renders the rules of several categories, those of the lowest one last.
     * @param {{ key: string, opacity: number }[]} entries Opacity from 0 to 1 by object category.
     * @returns {string}
     */
    static #rules(entries) {
        const sorted = [...entries].sort(
            (first, second) => second.opacity - first.opacity
        )
        const byCategory = sorted.map(({ key, opacity }) => {
            const rules = PcbObjectSelectors.of(key).map((selectors) =>
                PcbObjectOpacityCssRenderer.#fade(selectors, opacity)
            )
            // The own opacity of these areas is one of the whole area.
            if (key === 'keepouts' && opacity) {
                rules.push(
                    `${PcbObjectSelectors.KEEPOUTS} { ${SvgFadeCss.shareOfWhole(opacity)} }`
                )
            }
            return rules.join('')
        })
        return (
            byCategory.join('') +
            PcbObjectOpacityCssRenderer.#holesInGroups(sorted)
        )
    }

    /**
     * Renders the rules of holes in a pad or a via that fades as a whole. The
     * group weakens its hole as well, so the hole itself only loses what its
     * own slider asks for beyond that.
     * @param {{ key: string, opacity: number }[]} entries Opacity from 0 to 1 by object category, the lowest one last.
     * @returns {string}
     */
    static #holesInGroups(entries) {
        const isBetween = (opacity) => opacity > 0 && opacity < 1
        const own = entries.find(({ key }) => key === 'holes')?.opacity
        if (!isBetween(own)) return ''

        const holes = PcbObjectSelectors.of('holes').flat().join(', ')
        return entries
            .filter(
                ({ key, opacity }) =>
                    DRILLED.includes(key) && isBetween(opacity)
            )
            .flatMap(({ key, opacity }) =>
                PcbObjectSelectors.of(key).map((selectors) =>
                    PcbObjectOpacityCssRenderer.#fade(
                        selectors.map(
                            (selector) =>
                                `${selector}${LAYERED} :where(${holes})`
                        ),
                        Math.min(1, own / opacity)
                    )
                )
            )
            .join('')
    }

    /**
     * Renders the rules that weaken shapes by a share of their own opacity.
     * Programs that open an exported drawing and do not know the condition for
     * layered elements still fade them through their colors.
     * @param {string[]} selectors CSS selectors.
     * @param {number} opacity Opacity from 0 to 1.
     * @returns {string}
     */
    static #fade(selectors, opacity) {
        const list = selectors.join(', ')
        // What cannot be seen is not painted at all.
        if (!opacity) return `${list} { ${SvgFadeCss.whole(0)} }`

        const layered = selectors
            .map((selector) => selector + LAYERED)
            .join(', ')
        const { shareOfColors, whole } = SvgFadeCss
        return (
            `${list} { ${whole(1)} ${shareOfColors(opacity)} }` +
            `${layered} { ${whole(opacity)} ${shareOfColors(1)} }`
        )
    }
}
