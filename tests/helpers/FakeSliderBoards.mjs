import { FakeGerberPackage } from './FakeGerberPackage.mjs'
import { createNativePcbBuffer } from './FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from './FakeNativePcbDrawings.mjs'
import { FakeObjectRows } from './FakeObjectRows.mjs'

const NET = '(net 1 "NET_A")'
const SOLID = '(stroke (width 0.2) (type solid))'
const KEEPOUT = `(hatch edge 0.5) (connect_pads (clearance 0)) (min_thickness 0.25)
  (keepout (tracks not_allowed) (vias not_allowed) (pads allowed) (copperpour not_allowed) (footprints allowed))`

/** Layers of an Altium board by what they are for, on the top and bottom. */
const LAYERS = {
    copper: [1, 32],
    silkscreen: [33, 34],
    paste: [35, 36],
    mask: [37, 38]
}
const MECHANICAL = 57
const ALL_COPPER = 74
const NO_PART = 0xffff

/**
 * Writes made-up boards that show every kind of object on both sides. What
 * belongs to a part has another shape than what belongs to the board only.
 */
export class FakeSliderBoards {
    /**
     * Returns the files of a board.
     * @param {'KiCad' | 'Altium' | 'CircuitJSON' | 'Gerber'} format Name of the format.
     * @returns {{ [path: string]: string | Uint8Array }} Content by path.
     */
    static files(format) {
        if (format === 'Gerber') return FakeGerberPackage.varied()
        if (format === 'CircuitJSON') {
            return { 'made/board.json': JSON.stringify(FakeObjectRows.board()) }
        }
        return format === 'KiCad'
            ? { 'made/board.kicad_pcb': FakeSliderBoards.#kicad() }
            : {
                  'made/board.PcbDoc': new Uint8Array(
                      FakeSliderBoards.#altium()
                  )
              }
    }

    /**
     * Writes a KiCad board.
     * @returns {string}
     */
    static #kicad() {
        return `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
 (net 0 "") ${NET}
 (gr_rect (start 100 80) (end 160 120) ${SOLID} (fill none) (layer "Edge.Cuts"))
 ${['F', 'B'].map(FakeSliderBoards.#kicadSide).join('\n')}
 (footprint "PIN" (layer "F.Cu") (at 152 90)
  (property "Reference" "J1" (at 0 -4) (layer "F.SilkS"))
  (fp_line (start -2 2) (end 2 2) ${SOLID} (layer "B.SilkS"))
  (pad "1" thru_hole circle (at 0 0) (size 2 2) (drill 1) (layers "*.Cu" "*.Mask") ${NET}))
 (via (at 146 90) (size 1.6) (drill 0.8) (layers "F.Cu" "B.Cu") (net 1)))`
    }

    /**
     * Writes what lies on one side of the KiCad board.
     * @param {'F' | 'B'} side Name of the side.
     * @param {number} index Number of the side.
     * @returns {string}
     */
    static #kicadSide(side, index) {
        const effects = `(effects (font (size 1 1) (thickness 0.15))${index ? ' (justify mirror)' : ''})`
        const shape = (kind, layer) =>
            `(${kind}_line (start -3 ${layer === 'Cu' ? 1 : 2}) (end 3 2) ${SOLID} (layer "${side}.${layer}"))`
        const text = (kind, name, y, layer) =>
            `(${kind}_text ${kind === 'fp' ? 'user ' : ''}"${name}" (at 0 ${y}) (layer "${side}.${layer}") ${effects})`
        const at = (x, content) =>
            content.replace(
                /\((start|end|at) (\S+) (\S+)\)/g,
                (_, name, dx, dy) =>
                    `(${name} ${x + Number(dx)} ${100 + 10 * index + Number(dy)})`
            )

        return `(footprint "BOX" (layer "${side}.Cu") (at 108 ${90 + 20 * index})
  (property "Reference" "R${index + 1}" (at 0 -4) (layer "${side}.SilkS") ${effects})
  ${['Cu', 'SilkS', 'Mask'].map((layer) => shape('fp', layer)).join('\n  ')}
  ${text('fp', 'CU', 4, 'Cu')}
  (pad "1" smd rect (at -2 0) (size 1.5 1.5) (layers "${side}.Cu" "${side}.Mask") ${NET})
  (pad "2" smd custom (at 2 0) (size 0.6 0.6) (layers "${side}.Cu") ${NET} (options (clearance outline) (anchor rect))
   (primitives (gr_poly (pts (xy -0.7 -0.7) (xy 0.7 -0.7) (xy 0.7 0.7)) (width 0.1) (fill yes)))))
 ${at(126, ['Cu', 'SilkS', 'Mask'].map((layer) => shape('gr', layer) + text('gr', 'FREE', -3, layer)).join('\n '))}
 (target plus (at 134 ${100 + 10 * index}) (size 2) (width 0.2) (layer "${side}.SilkS"))
 (gr_rect (start 146 ${108 + 5 * index}) (end 150 ${110 + 5 * index}) ${SOLID} (fill solid) (layer "${side}.Cu"))
 (segment (start 138 ${86 + index}) (end 142 ${86 + index}) (width 0.5) (layer "${side}.Cu") (net 1))
 (arc (start 138 90) (mid 140 ${index ? 92 : 88}) (end 142 90) (width 0.4) (layer "${side}.Cu") (net 1))
 (zone (net 1) (net_name "NET_A") (layer "${side}.Cu") (hatch edge 0.5) (connect_pads (clearance 0.2)) (min_thickness 0.2) (fill yes)
  (polygon (pts (xy 138 100) (xy 142 100) (xy 142 104) (xy 138 104)))
  (filled_polygon (layer "${side}.Cu") (pts (xy 138 100) (xy 142 100) (xy 142 104) (xy 138 104))))
 ${['SilkS', 'Mask'].map((layer, place) => FakeSliderBoards.#kicadArea(side + '.' + layer, 108 + 4 * place)).join('\n ')}
 (zone (net 0) (net_name "") (layer "${side}.Cu") ${KEEPOUT}
  (polygon (pts (xy 146 100) (xy 150 100) (xy 150 104) (xy 146 104))))`
    }

    /**
     * Writes an area that KiCad fills beside the copper.
     * @param {string} layer Name of the layer.
     * @param {number} y Place from top to bottom.
     * @returns {string}
     */
    static #kicadArea(layer, y) {
        const points = `(pts (xy 138 ${y}) (xy 142 ${y}) (xy 142 ${y + 2}) (xy 138 ${y + 2}))`
        return `(zone (net 0) (net_name "") (layer "${layer}") (hatch edge 0.5) (connect_pads (clearance 0)) (min_thickness 0.2) (fill yes)
  (polygon ${points}) (filled_polygon (layer "${layer}") ${points}))`
    }

    /**
     * Writes an Altium board. Its parts have arcs and areas, while the board
     * has lines and fills.
     * @returns {ArrayBuffer}
     */
    static #altium() {
        const draw = FakeNativePcbDrawings
        const records = { Tracks6: [], Arcs6: [], Fills6: [], Regions6: [] }
        const texts = []
        for (const [index, x] of [300, 900].entries()) {
            const layers = Object.fromEntries(
                Object.entries(LAYERS).map(([name, pair]) => [
                    name,
                    pair[index]
                ])
            )
            const isMirrored = index === 1
            for (const layer of [...Object.values(layers), MECHANICAL]) {
                const y = 1000 + 10 * layer
                records.Arcs6.push(
                    draw.arc(
                        { layer, owner: index },
                        [x, 1700],
                        30 + layer,
                        [0, 90]
                    )
                )
                records.Tracks6.push(
                    draw.track({ layer, owner: NO_PART }, [
                        [x, y],
                        [x + 200, y]
                    ])
                )
            }
            records.Regions6.push(
                draw.region({ layer: layers.silkscreen, owner: index }, [
                    [x, 1500],
                    [x + 40, 1500],
                    [x + 40, 1540]
                ])
            )
            records.Fills6.push(
                draw.fill(
                    { layer: layers.copper, owner: NO_PART },
                    [
                        [x, 800],
                        [x + 100, 900]
                    ],
                    0
                ),
                draw.keepout(
                    draw.fill(
                        { layer: layers.copper, owner: NO_PART },
                        [
                            [x, 600],
                            [x + 100, 700]
                        ],
                        0
                    )
                )
            )
            for (const [layer, text] of [
                [layers.silkscreen, 'SILK'],
                [layers.copper, 'COPPER']
            ]) {
                texts.push(
                    draw.text(
                        { layer, owner: index, isMirrored },
                        [x, 400],
                        text
                    ),
                    draw.text(
                        { layer, owner: NO_PART, isMirrored },
                        [x, 300],
                        'FREE ' + text
                    )
                )
            }
            texts.push(
                draw.text(
                    {
                        layer: layers.silkscreen,
                        owner: index,
                        isMirrored,
                        margin: 8,
                        font: 'Arial'
                    },
                    [x, 200],
                    'INVERTED'
                )
            )
        }
        return createNativePcbBuffer(
            [
                ...['top', 'bottom'].map((side, index) => ({
                    designator: 'R' + (index + 1),
                    footprint: 'BOX',
                    side,
                    pads: [{ name: '1', x: 200 + 600 * index, y: 1600 }]
                })),
                {
                    designator: 'J1',
                    footprint: 'PIN',
                    side: 'top',
                    pads: [
                        {
                            name: '1',
                            x: 1500,
                            y: 1600,
                            layer: ALL_COPPER,
                            hole: 20
                        }
                    ]
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 2000, y: 0 },
                    { x: 2000, y: 2000 },
                    { x: 0, y: 2000 }
                ],
                layerNames: {
                    1: 'Top Layer',
                    32: 'Bottom Layer',
                    33: 'Top Overlay',
                    34: 'Bottom Overlay',
                    35: 'Top Paste',
                    36: 'Bottom Paste',
                    37: 'Top Solder',
                    38: 'Bottom Solder',
                    57: 'Mechanical 1',
                    74: 'Multi-Layer'
                },
                records: {
                    ...records,
                    Texts6: texts,
                    Vias6: [draw.via({}, [1500, 1200])]
                }
            }
        )
    }
}
