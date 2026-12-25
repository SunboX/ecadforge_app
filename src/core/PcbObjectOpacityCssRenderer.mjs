import { PcbObjectVisibilityModel } from './PcbObjectVisibilityModel.mjs'
import { SvgFadeCss } from './SvgFadeCss.mjs'

const PCB_OBJECT_VISIBILITY_SELECTORS = {
    // Tracks and areas of a side carry its name, too, but belong to no part.
    'components-top': ["[data-component-key][data-pcb-component-side='top']"],
    'components-bottom': [
        "[data-component-key][data-pcb-component-side='bottom']"
    ],
    tracks: ['.pcb-track', '.pcb-segment', '.pcb-arc'],
    vias: ['.pcb-via', '.pcb-via__pad'],
    pads: ['.pcb-pad', '.pcb-pad__ring', '.pcb-smd-pad'],
    holes: [
        '.pcb-via__hole',
        '.pcb-pad__hole',
        '.pcb-pad__hole--slot',
        '.pcb-via-drill',
        '.pcb-pad-drill'
    ],
    zones: ['.pcb-zone', '.pcb-polygon', '.pcb-fill', '.pcb-region'],
    keepouts: ['.pcb-keepout'],
    'footprint-text': [
        '.pcb-text',
        '.pcb-texts',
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
        return PcbObjectVisibilityModel.resolveOpacityEntries(
            hiddenObjectKeys,
            objectOpacities
        )
            .flatMap(({ key, opacity }) =>
                (PCB_OBJECT_VISIBILITY_SELECTORS[key] || []).map((selector) =>
                    SvgFadeCss.render(['.pcb-svg ' + selector], opacity, {
                        isImportant: true,
                        isWhole: TRANSLUCENT_OBJECTS.has(key)
                    })
                )
            )
            .join('')
    }
}
