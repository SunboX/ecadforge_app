/** Kinds that some formats call by another name. */
const KINDS = new Map([
    ['copper-text', 'text'],
    ['footprint', 'component'],
    ['pcb-component', 'component'],
    ['pcb-pad', 'pad'],
    ['pcb-smtpad', 'pad'],
    ['pcb-trace', 'track'],
    ['pcb-via', 'via'],
    ['silkscreen-text', 'text'],
    ['trace', 'track']
])

/** What the shapes of Gerber files are on a board. */
const GERBER_KINDS = new Map([
    ['arc', 'track'],
    ['drill', 'hole'],
    ['flash', 'pad'],
    ['line', 'track']
])

/** Fields of a plated hole: size with the copper around it, and without. */
const HOLE_SIZES = [
    ['outer_diameter', 'hole_diameter'],
    ['outer_width', 'hole_width'],
    ['outer_height', 'hole_height']
]

/**
 * Tells what a clicked or selected object of a board is. KiCad and Altium
 * boards state it as `type`, CircuitJSON boards as `kind`, and Gerber files
 * only name the shape.
 */
export class PcbCandidateKind {
    /**
     * Returns the kind of one object by the same name for all formats.
     * @param {object | null | undefined} candidate Hit or selected object.
     * @returns {string} Kind such as `pad`, or an empty text without any.
     */
    static of(candidate) {
        const kind = PcbCandidateKind.token(
            candidate?.kind || candidate?.type || candidate?.role
        )
        if (PcbCandidateKind.isGerber(candidate)) {
            return GERBER_KINDS.get(kind) || kind
        }
        return PcbCandidateKind.#ofHole(candidate) || KINDS.get(kind) || kind
    }

    /**
     * Tells whether an object is a shape of a Gerber or drill file.
     * @param {object | null | undefined} candidate Hit or selected object.
     * @returns {boolean}
     */
    static isGerber(candidate) {
        return PcbCandidateKind.token(candidate?.sourceFormat) === 'gerber'
    }

    /**
     * Normalizes a name of a format.
     * @param {unknown} value Raw name.
     * @returns {string}
     */
    static token(value) {
        return String(value || '')
            .trim()
            .toLowerCase()
            .replaceAll('_', '-')
    }

    /**
     * Returns the kind of an element that CircuitJSON boards call a via only
     * because it has a hole. With copper around the hole it is a pad. Drill
     * files of a Gerber package state the holes alone.
     * @param {object | null | undefined} candidate Hit or selected object.
     * @returns {string} Empty text for all other objects.
     */
    static #ofHole(candidate) {
        const source = candidate?.source || {}
        const element = source.elementType ?? source.type
        if (element === 'pcb_hole') return 'hole'
        if (element !== 'pcb_plated_hole') return ''
        // The hit of a click states the type of its element, but no sizes.
        const isBare =
            'shape' in source &&
            HOLE_SIZES.every(([outer, hole]) => source[outer] === source[hole])
        return isBare ? 'hole' : 'pad'
    }
}
