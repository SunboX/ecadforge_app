import { FakeGerberPackage } from './FakeGerberPackage.mjs'
import { createNativePcbBuffer } from './FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from './FakeNativePcbDrawings.mjs'

const MM_PER_MIL = 0.0254
const NO_PART = 0xffff
const ALL_COPPER = 74

/** Lengths in millimeters, counted from the lower left corner of the board. */
const BOARD = {
    size: [40, 24],
    area: [
        [2, 10],
        [26, 22]
    ],
    hole: 1,
    copper: { via: 1.6, pad: 2 },
    vias: [
        [8, 16],
        [32, 18]
    ],
    pads: [
        [16, 14],
        [32, 6]
    ],
    track: [
        [24, 6],
        [32, 6]
    ]
}

/**
 * Writes the same made-up board in every format: an area of copper on both
 * sides, with a via and a pad in it and one of each beside it. A track on the
 * top ends in the middle of the other pad.
 */
export class FakePouredBoards {
    /** Width and height in millimeters. */
    static SIZE = BOARD.size

    /** Places in the holes, beside their middle, in millimeters from the lower left corner. */
    static HOLES = [
        ['via in the area', [8.2, 16.1]],
        ['pad in the area', [16.2, 14.1]],
        ['via beside the area', [32.2, 18.1]],
        ['end of the track', [31.7, 6.1]]
    ]

    /** Places beside the holes, and whether copper is there on the top and on the bottom. */
    static COPPER = [
        ['ring of the via', [8.65, 16], true, true],
        ['ring of the pad', [32, 6.75], true, true],
        ['area', [4, 20], true, true],
        ['track', [27, 6], true, false],
        ['below the area', [4, 4], false, false]
    ]

    /**
     * Returns the files of the board.
     * @param {'KiCad' | 'Altium' | 'CircuitJSON' | 'Gerber'} format Name of the format.
     * @returns {{ [path: string]: string | Uint8Array }} Content by path.
     */
    static files(format) {
        return {
            KiCad: () => ({
                'made/board.kicad_pcb': FakePouredBoards.#kicad()
            }),
            Altium: () => ({ 'made/board.PcbDoc': FakePouredBoards.#altium() }),
            CircuitJSON: () => ({
                'made/board.json': JSON.stringify(
                    FakePouredBoards.#circuitJson()
                )
            }),
            Gerber: () => FakeGerberPackage.poured(BOARD)
        }[format]()
    }

    /**
     * Writes a KiCad board, which counts y down.
     * @returns {string}
     */
    static #kicad() {
        const { size, area, hole, copper, vias, pads, track } = BOARD
        const at = ([x, y]) => `${x} ${size[1] - y}`
        const [[left, low], [right, high]] = area
        const points = [
            [left, low],
            [right, low],
            [right, high],
            [left, high]
        ]
            .map((point) => `(xy ${at(point)})`)
            .join(' ')
        const zone = (layer) =>
            `(zone (net 1) (net_name "NET_A") (layer "${layer}") (hatch edge 0.5) (connect_pads yes (clearance 0.2)) (min_thickness 0.2) (fill yes)
  (polygon (pts ${points})) (filled_polygon (layer "${layer}") (pts ${points})))`
        const pad = (place, index) =>
            `(pad "${index + 1}" thru_hole circle (at ${at(place)}) (size ${copper.pad} ${copper.pad}) (drill ${hole}) (layers "*.Cu" "*.Mask") (net 1 "NET_A"))`

        return `(kicad_pcb (version 20221018) (generator pcbnew) (general (thickness 1.6))
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "NET_A")
 (gr_rect (start 0 0) (end ${size.join(' ')}) (stroke (width 0.1) (type solid)) (fill none) (layer "Edge.Cuts"))
 (footprint "PIN" (layer "F.Cu") (at 0 0) ${pads.map(pad).join('\n  ')})
 ${vias.map((place) => `(via (at ${at(place)}) (size ${copper.via}) (drill ${hole}) (layers "F.Cu" "B.Cu") (net 1))`).join('\n ')}
 (segment (start ${at(track[0])}) (end ${at(track[1])}) (width 0.5) (layer "F.Cu") (net 1))
 ${['F.Cu', 'B.Cu'].map(zone).join('\n ')})`
    }

    /**
     * Writes an Altium board, which counts in mil.
     * @returns {Uint8Array}
     */
    static #altium() {
        const { size, area, hole, copper, vias, pads, track } = BOARD
        const draw = FakeNativePcbDrawings
        const mil = (length) => length / MM_PER_MIL
        const [width, height] = size.map(mil)
        const place = (point) => point.map(mil)

        return new Uint8Array(
            createNativePcbBuffer(
                [
                    {
                        designator: 'J1',
                        footprint: 'PIN',
                        side: 'top',
                        pads: pads.map((point, index) => ({
                            name: String(index + 1),
                            x: mil(point[0]),
                            y: mil(point[1]),
                            layer: ALL_COPPER,
                            sizes: Array(3).fill(mil(copper.pad)),
                            hole: mil(hole),
                            isRound: true
                        }))
                    }
                ],
                {
                    outline: [
                        { x: 0, y: 0 },
                        { x: width, y: 0 },
                        { x: width, y: height },
                        { x: 0, y: height }
                    ],
                    layerNames: {
                        1: 'Top Layer',
                        32: 'Bottom Layer',
                        74: 'Multi-Layer'
                    },
                    records: {
                        Fills6: [1, 32].map((layer) =>
                            draw.fill(
                                { layer, owner: NO_PART },
                                area.map(place),
                                0
                            )
                        ),
                        Tracks6: [
                            draw.track(
                                { layer: 1, owner: NO_PART, width: mil(0.5) },
                                track.map(place)
                            )
                        ],
                        Vias6: vias.map((point) =>
                            draw.via(
                                { width: mil(copper.via), hole: mil(hole) },
                                place(point)
                            )
                        )
                    }
                }
            )
        )
    }

    /**
     * Writes a CircuitJSON board, whose middle is the origin.
     * @returns {object[]}
     */
    static #circuitJson() {
        const { size, area, hole, copper, vias, pads, track } = BOARD
        const [width, height] = size
        const at = ([x, y]) => ({ x: x - width / 2, y: y - height / 2 })
        const [low, high] = area.map(at)
        const layers = ['top', 'bottom']
        const round = (type, width) => (place, index) => ({
            type,
            [type + '_id']: type + '_' + index,
            ...(type === 'pcb_via' ? {} : { shape: 'circle' }),
            ...at(place),
            outer_diameter: width,
            hole_diameter: hole,
            layers
        })

        return [
            {
                type: 'pcb_board',
                pcb_board_id: 'pcb_board_0',
                center: { x: 0, y: 0 },
                width,
                height,
                thickness: 1.6,
                num_layers: 2
            },
            ...layers.map((layer) => ({
                type: 'pcb_copper_pour',
                pcb_copper_pour_id: 'pcb_copper_pour_' + layer,
                shape: 'rect',
                layer,
                center: { x: (low.x + high.x) / 2, y: (low.y + high.y) / 2 },
                width: high.x - low.x,
                height: high.y - low.y
            })),
            ...vias.map(round('pcb_via', copper.via)),
            ...pads.map(round('pcb_plated_hole', copper.pad)),
            {
                type: 'pcb_trace',
                pcb_trace_id: 'pcb_trace_0',
                route: track.map((point) => ({
                    route_type: 'wire',
                    ...at(point),
                    width: 0.5,
                    layer: 'top'
                }))
            }
        ]
    }
}
