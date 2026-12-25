import { FakePartDocuments } from './FakePartDocuments.mjs'

const AREA = 'pts (xy -1 -0.6) (xy 1 -0.6) (xy 0.3 0.6) (xy -1 0.6)'

/** Drawings of the pads that have a shape of their own. */
const OWN_SHAPES = {
    'own area': `(gr_poly (${AREA}) (width 0) (fill yes))`,
    'own area with an edge': `(gr_poly (${AREA}) (width 0.2) (fill yes))`,
    'own lines': `(gr_line (start -1 0) (end 1 0) (width 0.4))
        (gr_line (start 0 -0.8) (end 0 0.8) (width 0.4))`,
    'own ring': '(gr_circle (center 0 0) (end 0.8 0) (width 0.3) (fill none))'
}

/** What KiCad writes for the shape of a pad, with what follows its layers. */
const SHAPES = {
    rectangle: ['rect', ''],
    circle: ['circle', ''],
    oval: ['oval', ''],
    'round corners': ['roundrect', '(roundrect_rratio 0.25)'],
    'cut corners': [
        'roundrect',
        '(roundrect_rratio 0) (chamfer_ratio 0.3) (chamfer top_left)'
    ],
    trapezoid: ['trapezoid', ''],
    ...Object.fromEntries(
        Object.entries(OWN_SHAPES).map(([name, drawing]) => [
            name,
            [
                'custom',
                `(options (clearance outline) (anchor circle)) (primitives ${drawing})`
            ]
        ])
    )
}

/**
 * Writes fake KiCad boards that show every kind of pad.
 */
export class FakePadBoards {
    /** Names of all shapes. */
    static SHAPES = Object.freeze(Object.keys(SHAPES))

    /** Places on a board: type of the pad and its layers. */
    static PLACES = Object.freeze({
        'on the top': ['smd', '"F.Cu" "F.Mask"'],
        'on the bottom': ['smd', '"B.Cu" "B.Mask"'],
        'contact on the top': ['connect', '"F.Cu" "F.Mask"'],
        'contact on the bottom': ['connect', '"B.Cu" "B.Mask"'],
        'inside of the board': ['smd', '"In1.Cu"'],
        drilled: ['thru_hole', '"*.Cu" "*.Mask"']
    })

    /**
     * Writes a board with every shape in every place. The number of a pad tells
     * both, such as `drilled, oval`. All pads belong to one part, `U1`.
     * @param {string[]} [others] Further footprints.
     * @returns {string}
     */
    static all(others = []) {
        const pads = Object.entries(FakePadBoards.PLACES).flatMap(
            ([place, [type, layers]], row) =>
                Object.entries(SHAPES).map(
                    ([name, [shape, more]], column) =>
                        `(pad "${place}, ${name}" ${type} ${shape}
                            (at ${4 * column} ${4 * row}) (size 2 1.4)
                            ${shape === 'trapezoid' ? '(rect_delta 0.6 0)' : ''}
                            ${type === 'thru_hole' ? '(drill 0.4)' : ''}
                            (layers ${layers}) ${more})`
                )
        )
        const footprint = FakePartDocuments.footprint({
            pads: [],
            more: pads.join(' ')
        })
        return FakePartDocuments.board([footprint, ...others], 1)
    }
}
