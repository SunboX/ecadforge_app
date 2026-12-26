import { PcbMarkedObjectCss } from './PcbMarkedObjectCss.mjs'
import { PcbObjectVisibilityModel } from './PcbObjectVisibilityModel.mjs'
import { SvgFadeCss } from './SvgFadeCss.mjs'

const PCB_OBJECT_VISIBILITY_SELECTORS = {
    // Tracks and areas of a side carry its name, too, but belong to no part.
    'components-top': ["[data-component-key][data-pcb-component-side='top']"],
    'components-bottom': [
        "[data-component-key][data-pcb-component-side='bottom']"
    ],
    tracks: ['.pcb-track', '.pcb-segment', '.pcb-arc'],
    vias: ['.pcb-via'],
    pads: ['.pcb-pad', '.pcb-smd-pad'],
    holes: [
        '.pcb-via__hole',
        '.pcb-pad__hole',
        '.pcb-pad__hole--slot',
        '.pcb-via-drill',
        '.pcb-pad-drill'
    ],
    zones: [
        '.pcb-zone',
        // KiCad also fills areas on the silkscreen and the solder mask.
        '.pcb-drawing--zone',
        '.pcb-polygon',
        '.pcb-fill',
        '.pcb-region'
    ],
    keepouts: ['.pcb-keepout'],
    'footprint-text': [
        // Altium boards have such a group, too, but their texts fade one by one.
        '.pcb-footprints.pcb-texts',
        '.pcb-reference',
        '.pcb-value',
        '.pcb-footprint-text'
    ],
    'rats-nest': ['.pcb-ratsnest', '.pcb-ratsnest-line', '.pcb-airwire'],
    'solder-mask': ['.pcb-solder-mask', '.pcb-soldermask'],
    'solder-paste': ['.pcb-solder-paste', '.pcb-solderpaste'],
    silkscreen: [
        '.pcb-silkscreen',
        '.pcb-silkscreen-text',
        '.pcb-silkscreen-line'
    ],
    fabrication: [
        '.pcb-fabrication',
        '.pcb-fabrication-note',
        '.pcb-note',
        '.pcb-dimension'
    ],
    courtyards: ['.pcb-courtyard'],
    groups: ['.pcb-groups', '.pcb-group-outline'],
    'anchor-offsets': ['.pcb-anchor-offsets', '.pcb-anchor-offset'],
    grid: ['.pcb-grid', '.schematic-grid', '.grid'],
    page: [
        '.pcb-board',
        '.board-outline',
        '.board-outline--stroke',
        '.sheet-backdrop'
    ]
}

// Keepouts have translucent areas of their own.
const TRANSLUCENT_OBJECTS = new Set(['keepouts'])

/**
 * Renders SVG-local CSS for PCB object opacity categories.
 */
export class PcbObjectOpacityCssRenderer {
    /**
     * Renders SVG-local CSS rules for object opacity categories.
     * @param {string[]} hiddenObjectKeys Hidden object category keys.
     * @param {{ [objectKey: string]: number }} objectOpacities Object opacity map.
     * @returns {string}
     */
    static render(hiddenObjectKeys = [], objectOpacities = {}) {
        const entries = PcbObjectVisibilityModel.resolveOpacityEntries(
            hiddenObjectKeys,
            objectOpacities
        )
        return PcbObjectOpacityCssRenderer.#rules(entries, entries)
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
        const others = PcbObjectVisibilityModel.resolveOpacityEntries(
            [],
            otherOpacities
        )
        const lowered = PcbObjectVisibilityModel.resolveOpacityEntries(
            hiddenObjectKeys,
            objectOpacities
        )
        const moving = [
            ...lowered,
            ...Object.keys(objectOpacities)
                .filter((key) => !lowered.some((entry) => entry.key === key))
                .map((key) => ({ key, opacity: 1 }))
        ]
        return (
            PcbObjectOpacityCssRenderer.#shownAgain(moving, others) +
            PcbObjectOpacityCssRenderer.#rules(moving, [...others, ...moving])
        )
    }

    /**
     * Renders the rules that bring back what the stored value of a moving
     * slider hides. Only a value of 0 percent hides shapes, others fade them.
     * What another slider hides stays hidden.
     * @param {{ key: string, opacity: number }[]} moving Categories of the moving sliders.
     * @param {{ key: string, opacity: number }[]} others Lowered categories of the other sliders.
     * @returns {string}
     */
    static #shownAgain(moving, others) {
        const selectorsOf = (entries) =>
            entries.flatMap(
                ({ key }) => PCB_OBJECT_VISIBILITY_SELECTORS[key] || []
            )
        const hidden = selectorsOf(others.filter(({ opacity }) => !opacity))
        // `:where()` keeps the weight of the selectors as it is.
        const condition = hidden.length
            ? `:not(:where(${hidden.join(', ')}))`
            : ''
        return selectorsOf(moving)
            .map(
                (selector) =>
                    `.pcb-svg ${selector}${condition} { opacity: 1 !important; }`
            )
            .join('')
    }

    /**
     * Renders the rules by the classes and by the marks of the shapes.
     * @param {{ key: string, opacity: number }[]} entries Categories that need rules by their classes.
     * @param {{ key: string, opacity: number }[]} allEntries All lowered categories, which compete for marked objects.
     * @returns {string}
     */
    static #rules(entries, allEntries) {
        return (
            entries
                .flatMap(({ key, opacity }) =>
                    (PCB_OBJECT_VISIBILITY_SELECTORS[key] || []).map(
                        (selector) =>
                            SvgFadeCss.render(
                                ['.pcb-svg ' + selector],
                                opacity,
                                {
                                    isImportant: true,
                                    isShare: true,
                                    isWhole: TRANSLUCENT_OBJECTS.has(key)
                                }
                            )
                    )
                )
                .join('') +
            PcbMarkedObjectCss.render(
                allEntries,
                PCB_OBJECT_VISIBILITY_SELECTORS
            )
        )
    }
}
