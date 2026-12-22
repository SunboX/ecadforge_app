import { FakePartDocuments } from './FakePartDocuments.mjs'

/** Reference that several parts of the fake boards carry. */
const SHARED = 'LOGO**'

/**
 * Builds fake boards on which several parts carry one reference, in each form
 * the app draws: KiCad's native model, Altium's native model, and CircuitJSON.
 */
export class FakeSharedReferenceBoards {
    /** Reference that three parts of every board share. */
    static SHARED = SHARED

    /**
     * Places of the parts in millimeters. The third one lies on the bottom.
     */
    static PLACES = Object.freeze([
        { reference: SHARED, x: 60, y: 60, width: 1 },
        { reference: SHARED, x: 80, y: 60, width: 2 },
        { reference: SHARED, x: 70, y: 80, width: 3, isBottom: true },
        { reference: 'R1', x: 80, y: 80, width: 1 },
        { reference: 'R10', x: 60, y: 80, width: 1 }
    ])

    /**
     * Opens the board as a KiCad file, with a sheet beside it on demand.
     * @param {{ sheet?: string[] }} [options] References on the sheet.
     * @returns {Promise<{ id: string, documentModel: object }[]>}
     */
    static async kicad({ sheet } = {}) {
        return FakePartDocuments.open({
            'made/shared.kicad_pcb': FakePartDocuments.board(
                FakeSharedReferenceBoards.PLACES.map((place) =>
                    FakePartDocuments.footprint({
                        ...place,
                        pads: [
                            ['1', -1, 0, 0, place.width, 0.5],
                            ['2', 1, 0, 0, place.width, 0.5]
                        ]
                    })
                )
            ),
            ...(sheet
                ? {
                      'made/shared.kicad_sch': FakePartDocuments.sheet(
                          sheet.map((reference, index) => ({
                              reference,
                              place: `(at ${50.8 + 25.4 * index} 63.5 0)`
                          }))
                      )
                  }
                : {})
        })
    }

    /**
     * Builds the board as CircuitJSON without any native model.
     * @returns {object[]}
     */
    static circuitJson() {
        return [
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 70, y: 70 },
                width: 60,
                height: 60,
                thickness: 1.6,
                num_layers: 2,
                material: 'fr4'
            },
            ...FakeSharedReferenceBoards.PLACES.flatMap((place, index) => {
                const layer = place.isBottom ? 'bottom' : 'top'
                return [
                    {
                        type: 'source_component',
                        source_component_id: 'source_' + index,
                        ftype: 'simple_chip',
                        name: place.reference
                    },
                    {
                        type: 'pcb_component',
                        pcb_component_id: 'part_' + index,
                        source_component_id: 'source_' + index,
                        center: { x: place.x, y: place.y },
                        width: 4,
                        height: 2,
                        rotation: 0,
                        layer
                    },
                    {
                        type: 'pcb_smtpad',
                        pcb_smtpad_id: 'pad_' + index,
                        pcb_component_id: 'part_' + index,
                        shape: 'rect',
                        x: place.x,
                        y: place.y,
                        width: place.width,
                        height: 0.5,
                        layer,
                        port_hints: ['1']
                    }
                ]
            })
        ]
    }

    /**
     * Builds the board as a native Altium model, whose parts have no ids.
     * @returns {object}
     */
    static altium() {
        const places = FakeSharedReferenceBoards.PLACES.map((place) => ({
            ...place,
            x: place.x * 10,
            y: place.y * 10
        }))
        return {
            sourceFormat: 'altium',
            kind: 'pcb',
            pcb: {
                boardOutline: {
                    minX: 400,
                    minY: 400,
                    widthMil: 600,
                    heightMil: 600,
                    segments: []
                },
                primitiveLayers: [
                    { layerId: 1, name: 'Top Layer' },
                    { layerId: 32, name: 'Bottom Layer' }
                ],
                components: places.map((place, index) => ({
                    componentIndex: index,
                    designator: place.reference,
                    layer: place.isBottom ? 'BOTTOM' : 'TOP',
                    pattern: 'LAND',
                    x: place.x,
                    y: place.y,
                    rotation: 0
                })),
                pads: places.map((place, index) => ({
                    componentIndex: index,
                    name: '1',
                    x: place.x,
                    y: place.y,
                    layerId: place.isBottom ? 32 : 1,
                    sizeTopX: 10 * place.width,
                    sizeTopY: 10,
                    sizeBottomX: 10 * place.width,
                    sizeBottomY: 10,
                    shapeTop: 2,
                    shapeBottom: 2,
                    rotation: 0
                })),
                tracks: [],
                arcs: [],
                vias: [],
                fills: [],
                texts: []
            }
        }
    }
}
