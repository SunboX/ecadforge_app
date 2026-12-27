/** Room that every object has for itself, in millimeters. */
const CELL = 10

/** Parts by the side of the board that they lie on. */
const PARTS = { top: 'R1', bottom: 'R2' }

const wire = ({ x, y }, layer) =>
    [x - 1, x + 1].map((end) => ({
        route_type: 'wire',
        x: end,
        y,
        width: 0.4,
        layer
    }))
const corners = ({ x, y }) =>
    [
        [-1, -1],
        [1, -1],
        [1, 1]
    ].map(([right, up]) => ({ x: x + right, y: y + up }))
const pad = ({ x, y }) => ({
    type: 'pcb_smtpad',
    shape: 'rect',
    x,
    y,
    width: 2,
    height: 1
})
const note = (kind, source) => (at, layer) => ({
    type: `pcb_${kind}_text`,
    ...(source && { source_layer: `${layer === 'top' ? 'F' : 'B'}.${source}` }),
    text: 'MADE',
    font: 'tscircuit2024',
    font_size: 1,
    anchor_position: at,
    anchor_alignment: 'center'
})

/** Objects of a part, by name. */
const OF_PART = {
    pad,
    'line track': (at, layer) => ({
        type: 'pcb_trace',
        route: wire(at, layer)
    }),
    'drilled pad': ({ x, y }) => ({
        type: 'pcb_plated_hole',
        shape: 'circle',
        x,
        y,
        outer_diameter: 2,
        hole_diameter: 1,
        layers: ['top', 'bottom']
    }),
    'bare hole': ({ x, y }) => ({
        type: 'pcb_hole',
        hole_shape: 'circle',
        x,
        y,
        hole_diameter: 1
    }),
    'silkscreen line': ({ x, y }) => ({
        type: 'pcb_silkscreen_line',
        x1: x - 1,
        y1: y,
        x2: x + 1,
        y2: y,
        stroke_width: 0.2
    }),
    'silkscreen text': note('silkscreen'),
    'mask line': (at, layer) => ({
        type: 'pcb_note_path',
        source_layer: layer === 'top' ? 'F.Mask' : 'B.Mask',
        route: corners(at),
        stroke_width: 0.2
    }),
    paste: ({ x, y }) => ({
        type: 'pcb_solder_paste',
        shape: 'rect',
        x,
        y,
        width: 2,
        height: 1
    }),
    'fabrication text': note('fabrication_note', 'Fab'),
    'fabrication dimension': ({ x, y }) => ({
        type: 'pcb_fabrication_note_dimension',
        from: { x: x - 1, y },
        to: { x: x + 1, y },
        text: '2 mm',
        font: 'tscircuit2024',
        font_size: 1,
        arrow_size: 0.4
    }),
    courtyard: (center) => ({
        type: 'pcb_courtyard_rect',
        center,
        width: 4,
        height: 4
    }),
    keepout: (center, layer) => ({
        type: 'pcb_keepout',
        shape: 'rect',
        layers: [layer],
        center,
        width: 2,
        height: 2
    })
}

/** Objects that belong to no part, by name. */
const OF_BOARD = {
    pad,
    track: (at, layer) => ({ type: 'pcb_trace', route: wire(at, layer) }),
    'via ring': (at) => ({ ...pad(at), source_type: 'via' }),
    zone: (at) => ({
        type: 'pcb_copper_pour',
        shape: 'polygon',
        points: corners(at)
    }),
    'zone edge': (at, layer) => ({
        type: 'pcb_trace',
        pcb_copper_pour_id: 'some zone',
        source_type: 'polygon',
        route: wire(at, layer)
    }),
    'silkscreen zone': (center, layer) => ({
        type: 'pcb_note_rect',
        source_layer: layer === 'top' ? 'F.SilkS' : 'B.SilkS',
        source_type: 'zone',
        center,
        width: 2,
        height: 2
    }),
    'silkscreen text': note('note', 'SilkS'),
    'copper text': note('note', 'Cu'),
    'fabrication text': note('note')
}

/** Objects that lie on no side, by name. */
const OF_BOTH_SIDES = {
    via: ({ x, y }) => ({
        type: 'pcb_via',
        x,
        y,
        outer_diameter: 2,
        hole_diameter: 1,
        layers: ['top', 'bottom']
    }),
    'board cutout': (center) => ({
        type: 'pcb_cutout',
        shape: 'rect',
        center,
        width: 2,
        height: 2
    })
}

/**
 * CircuitJSON rows of a made-up board that shows every kind of object on both
 * sides. The ids of the rows name the objects. Every object has a square of the
 * board for itself.
 */
export class FakeObjectRows {
    /**
     * Returns the rows of the board.
     * @returns {object[]}
     */
    static board() {
        return [
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 11 * CELL, y: 1.5 * CELL },
                width: 22 * CELL,
                height: 3 * CELL,
                thickness: 1.6,
                num_layers: 2
            },
            ...FakeObjectRows.#net(),
            {
                type: 'pcb_group',
                pcb_group_id: 'pcb_group_1',
                source_group_id: 'source_group_1',
                center: { x: 2, y: 28 },
                width: 2,
                height: 2,
                anchor_position: { x: 2, y: 28 },
                pcb_component_ids: Object.values(PARTS)
            },
            ...Object.entries(PARTS).flatMap(([layer, part]) =>
                FakeObjectRows.#part(layer, part)
            ),
            ...FakeObjectRows.objects().map(({ row }) => row)
        ]
    }

    /**
     * Lists the objects.
     * @returns {{ name: string, side: string, place: number[], row: object }[]} Name, side of the board or an empty text for both, middle in millimeters, and row of each object.
     */
    static objects() {
        return [
            ...Object.entries(PARTS).flatMap(([layer, part], line) => [
                ...FakeObjectRows.#place(OF_PART, { layer, part }, line),
                ...FakeObjectRows.#place(OF_BOARD, { layer }, line, 13)
            ]),
            ...FakeObjectRows.#place(OF_BOTH_SIDES, {}, 2)
        ]
    }

    /**
     * Places objects beside each other.
     * @param {{ [name: string]: Function }} kinds Builders of the rows.
     * @param {{ layer?: string, part?: string }} owner Side and part of the objects.
     * @param {number} line Line of the board, from bottom to top.
     * @param {number} [first] Square of the first object.
     * @returns {{ name: string, side: string, place: number[], row: object }[]}
     */
    static #place(kinds, { layer = '', part }, line, first = 1) {
        return Object.entries(kinds).map(([kind, build], index) => {
            const [x, y] = [first + index, line].map(
                (square) => (square + 0.5) * CELL
            )
            const name = [part || layer, kind].filter(Boolean).join(' ')
            const { type, ...row } = build({ x, y }, layer || 'top')
            return {
                name,
                side: layer,
                place: [x, y],
                row: {
                    type,
                    [`${type}_id`]: name,
                    ...(layer && { layer }),
                    ...(part && { pcb_component_id: part }),
                    ...row
                }
            }
        })
    }

    /**
     * Returns the rows of a part itself.
     * @param {string} layer Side of the part.
     * @param {string} part Name of the part.
     * @returns {object[]}
     */
    static #part(layer, part) {
        return [
            {
                type: 'source_component',
                source_component_id: `source ${part}`,
                name: part,
                ftype: 'simple_chip'
            },
            {
                type: 'pcb_component',
                pcb_component_id: part,
                pcb_group_id: 'pcb_group_1',
                source_component_id: `source ${part}`,
                center: { x: 4, y: layer === 'top' ? 4 : 14 },
                layer,
                rotation: 0,
                width: 1,
                height: 1
            }
        ]
    }

    /**
     * Returns the rows of a net that no track connects.
     * @returns {object[]}
     */
    static #net() {
        return [
            {
                type: 'source_net',
                source_net_id: 'net',
                name: 'NET_A',
                member_source_group_ids: []
            },
            ...Object.values(PARTS).flatMap((part, index) => [
                {
                    type: 'source_port',
                    source_port_id: `port ${part}`,
                    source_component_id: `source ${part}`,
                    source_net_id: 'net',
                    name: '1'
                },
                {
                    type: 'pcb_port',
                    pcb_port_id: `${part} port`,
                    source_port_id: `port ${part}`,
                    pcb_component_id: part,
                    x: 6,
                    y: 4 + 10 * index,
                    layers: ['top', 'bottom']
                }
            ])
        ]
    }
}
