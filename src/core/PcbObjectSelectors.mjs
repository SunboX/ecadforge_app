/**
 * Marks and classes that mean the same in the drawings of all formats, by
 * object category. KiCad and Altium boards mark the side of the part and what
 * the layer is for, each library in words of its own.
 */
const MARKS = {
    'components-top': ["[data-component-side='top']"],
    'components-bottom': ["[data-component-side='bottom']"],
    zones: [
        // KiCad also fills areas on the silkscreen and the solder mask.
        '.pcb-drawing--zone',
        '.pcb-polygon',
        '.pcb-fill',
        '.pcb-region'
    ],
    keepouts: ['.pcb-keepout', "[data-layer-role='keepout']"],
    'footprint-text': ['.pcb-text', '.pcb-label'],
    'rats-nest': ['.pcb-ratsnest-line'],
    'solder-mask': [
        '.pcb-solder-mask',
        "[data-layer-role='solder-mask']",
        "[data-layer-role='mask']"
    ],
    'solder-paste': ['.pcb-solder-paste', "[data-layer-role='paste']"],
    silkscreen: [
        '.pcb-silkscreen',
        "[data-layer-role='silkscreen']",
        "[data-layer-role='overlay']"
    ],
    fabrication: [
        "[data-layer-role='mechanical']",
        "[data-layer-role='assembly']",
        "[data-layer-role='documentation']"
    ],
    groups: ['.pcb-group-outline'],
    'anchor-offsets': ['.pcb-anchor-offset'],
    grid: ['.pcb-grid', '.schematic-grid', '.grid'],
    page: [
        '.pcb-board',
        '.board-outline',
        '.gerber-role-board-outline',
        '.sheet-backdrop'
    ]
}

/**
 * Classes that tell the category in the drawings of these formats only. A shape
 * of a CircuitJSON board can have the class of a pad and be the ring of a via,
 * and a hole without copper is a group that fades as a whole.
 */
const NATIVE_CLASSES = {
    tracks: ['.pcb-track', '.pcb-segment', '.pcb-arc'],
    vias: ['.pcb-via'],
    pads: ['.pcb-pad'],
    holes: [
        '.pcb-via__hole',
        '.pcb-pad__hole',
        '.pcb-via-drill',
        '.pcb-pad-drill'
    ],
    zones: ['.pcb-zone'],
    fabrication: ['.pcb-fabrication', '.pcb-dimension']
}
const NATIVE_FORMATS = ['kicad', 'altium', 'gerber']

/** Classes of CircuitJSON shapes that go without names, as they have just one. */
const PLAIN_CLASSES = { tracks: '.pcb-track', pads: '.pcb-pad' }

/**
 * Finds the shapes of a board drawing that belong to a category of objects. The
 * drawings of CircuitJSON boards name the categories of every shape, those of
 * KiCad boards the ones of copper that is neither a track nor a zone.
 */
export class PcbObjectSelectors {
    /**
     * Areas that a drawing weakens by an `opacity` of their own if they lie on
     * the other side of the board.
     */
    static KEEPOUTS = '.pcb-svg .pcb-keepout'

    /**
     * Lists the selectors of one category. All of them weigh the same, so among
     * the rules for shapes that belong to several categories the last one wins.
     * Selectors that old programs do not know stand in a list of their own,
     * because such programs drop the whole rule.
     * @param {string} category Object category.
     * @returns {string[][]} Lists of selectors for a rule each.
     */
    static of(category) {
        const known = [
            `[data-pcb-objects~='${category}']`,
            ...(MARKS[category] || [])
        ].map((selector) => '.pcb-svg ' + selector)
        for (const name of NATIVE_CLASSES[category] || []) {
            known.push(
                ...NATIVE_FORMATS.map((format) => `.pcb-svg--${format} ${name}`)
            )
        }

        const plain = PLAIN_CLASSES[category]
        // Nothing but this rule reaches such a shape, so its weight is no matter.
        return plain
            ? [
                  known,
                  [`.pcb-svg--circuitjson ${plain}:not([data-pcb-objects])`]
              ]
            : [known]
    }
}
