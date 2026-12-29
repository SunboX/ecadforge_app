import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { LoadedDesignNetlistService } from '../../../src/core/webmcp/LoadedDesignNetlistService.mjs'

/**
 * Builds a service over fake loaded documents.
 * @param {object[]} documents Document entries.
 * @param {string} [activeDocumentId] Active document id.
 * @returns {LoadedDesignNetlistService}
 */
function createService(documents, activeDocumentId = 'doc-1') {
    return new LoadedDesignNetlistService({
        getSnapshot: () => ({
            documents,
            activeDocumentId,
            documentModel:
                documents.find((entry) => entry.id === activeDocumentId)
                    ?.documentModel || null
        })
    })
}

/**
 * Builds one fake schematic document to exercise matching PCB selection.
 * @returns {object}
 */
function createSchematicDocument() {
    return {
        fileName: 'logic.SchDoc',
        kind: 'schematic',
        summary: { title: 'Logic Sheet' },
        schematic: {
            components: [{ designator: 'U1', value: 'controller' }],
            nets: [
                {
                    name: 'I2C_SDA',
                    pins: [{ refdes: 'U1', designator: '5', name: 'SDA' }]
                }
            ]
        },
        bom: []
    }
}

/**
 * Builds one fake PCB document with placement, routing, rule, and fab metadata.
 * @returns {object}
 */
function createPcbDocument() {
    return {
        fileName: 'logic.PcbDoc',
        kind: 'pcb',
        summary: { title: 'Logic Board' },
        pcb: {
            boardOutline: {
                minX: 0,
                minY: 0,
                widthMil: 1000,
                heightMil: 500,
                segments: [{}, {}, {}, {}]
            },
            layers: [
                { layerId: 1, name: 'Top Layer', role: 'copper' },
                { layerId: 16, name: 'Bottom Layer', role: 'copper' },
                { layerId: 21, name: 'Top Overlay', role: 'silkscreen' }
            ],
            components: [
                {
                    designator: 'U1',
                    pattern: 'MCU-FAKE-48',
                    x: 100,
                    y: 200,
                    rotation: 90,
                    layer: 'TOP',
                    modelName: 'MCU_FAKE.step',
                    modelPath: 'models/MCU_FAKE.step',
                    pads: [
                        { designator: '5', net: 'I2C_SDA' },
                        { designator: '3', net: 'PP3V3' }
                    ]
                },
                {
                    designator: 'R1',
                    pattern: 'RC0402-4K7',
                    x: 300,
                    y: 220,
                    rotation: 0,
                    layer: 'BOTTOM',
                    pads: [
                        { designator: '2', net: 'I2C_SDA' },
                        { designator: '1', net: 'PP3V3' }
                    ]
                },
                {
                    designator: 'C1',
                    pattern: 'CC0402-1UF',
                    x: 320,
                    y: 240,
                    rotation: 180,
                    layer: 'TOP',
                    pads: [
                        { designator: '1', net: 'PP3V3' },
                        { designator: '2', net: 'GND' }
                    ]
                }
            ],
            pads: [
                {
                    refdes: 'U1',
                    designator: '5',
                    net: 'I2C_SDA',
                    layer: 'Top Layer',
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                },
                {
                    refdes: 'U1',
                    designator: '3',
                    net: 'PP3V3',
                    layer: 'Top Layer',
                    holeDiameter: 12,
                    isPlated: true,
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                },
                {
                    refdes: 'R1',
                    designator: '2',
                    net: 'I2C_SDA',
                    layer: 'Bottom Layer',
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                },
                {
                    refdes: 'R1',
                    designator: '1',
                    net: 'PP3V3',
                    layer: 'Bottom Layer',
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                },
                {
                    refdes: 'C1',
                    designator: '1',
                    net: 'PP3V3',
                    layer: 'Top Layer',
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                },
                {
                    refdes: 'C1',
                    designator: '2',
                    net: 'GND',
                    layer: 'Top Layer',
                    solderMaskExpansion: 2,
                    solderPasteExpansion: 0
                }
            ],
            nets: [
                {
                    name: 'I2C_SDA',
                    pads: [
                        { refdes: 'U1', designator: '5' },
                        { refdes: 'R1', designator: '2' }
                    ]
                },
                {
                    name: 'PP3V3',
                    pads: [
                        { refdes: 'U1', designator: '3' },
                        { refdes: 'R1', designator: '1' },
                        { refdes: 'C1', designator: '1' }
                    ]
                },
                {
                    name: 'GND',
                    pads: [{ refdes: 'C1', designator: '2' }]
                }
            ],
            tracks: [
                { net: 'I2C_SDA', layer: 'Top Layer', width: 6 },
                { net: 'PP3V3', layer: 'Top Layer', width: 12 }
            ],
            vias: [
                {
                    net: 'PP3V3',
                    layer: 'Top Layer',
                    x: 500,
                    y: 250,
                    diameter: 24,
                    holeDiameter: 12,
                    isPlated: true
                }
            ],
            fills: [{ net: 'GND', layer: 'Bottom Layer' }],
            texts: [
                { text: 'U1', layer: 'Top Overlay' },
                { text: 'R1', layer: 'Top Overlay' },
                { text: 'C1', layer: 'Top Overlay' }
            ],
            rules: [
                {
                    name: 'Default Clearance',
                    enabled: true,
                    priority: 1,
                    scope1Expression: 'All',
                    ruleType: {
                        kind: 'clearance',
                        category: 'electrical',
                        displayName: 'Clearance'
                    },
                    typedConstraints: {
                        clearance: {
                            minimum: { value: 6, unit: 'mil' }
                        }
                    }
                },
                {
                    name: 'Signal Width',
                    enabled: false,
                    priority: 2,
                    scope1Expression: "InNetClass('Default')",
                    ruleType: {
                        kind: 'width',
                        category: 'routing',
                        displayName: 'Track Width'
                    },
                    typedConstraints: {
                        width: {
                            minimum: { value: 6, unit: 'mil' },
                            preferred: { value: 8, unit: 'mil' }
                        }
                    }
                }
            ]
        },
        bom: []
    }
}

/**
 * Builds one canonical CircuitJSON PCB document.
 * @returns {object}
 */
function createCanonicalPcbDocument() {
    return Parser.parse({
        fileName: 'canonical-board.json',
        data: JSON.stringify([
            {
                type: 'source_component',
                source_component_id: 'source_u1',
                name: 'U1',
                ftype: 'simple_chip'
            },
            {
                type: 'source_port',
                source_port_id: 'source_u1_pin_1',
                source_component_id: 'source_u1',
                name: 'IO',
                pin_number: 1
            },
            {
                type: 'source_net',
                source_net_id: 'source_net_signal',
                name: 'SIGNAL',
                member_source_group_ids: []
            },
            {
                type: 'source_trace',
                source_trace_id: 'source_trace_signal',
                connected_source_net_ids: ['source_net_signal'],
                connected_source_port_ids: ['source_u1_pin_1']
            },
            {
                type: 'pcb_board',
                pcb_board_id: 'board_1',
                center: { x: 12.7, y: 6.35 },
                width: 25.4,
                height: 12.7,
                thickness: 1.6,
                num_layers: 2,
                min_trace_width: 0.1524
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'pcb_u1',
                source_component_id: 'source_u1',
                center: { x: 2.54, y: 5.08 },
                width: 3,
                height: 2,
                rotation: 90,
                layer: 'top'
            },
            {
                type: 'pcb_smtpad',
                pcb_smtpad_id: 'pcb_u1_pad_1',
                pcb_component_id: 'pcb_u1',
                shape: 'rect',
                x: 2.54,
                y: 5.08,
                width: 1,
                height: 0.5,
                layer: 'top',
                port_hints: ['1']
            },
            {
                type: 'pcb_trace',
                pcb_trace_id: 'pcb_trace_signal',
                source_trace_id: 'source_trace_signal',
                route: [
                    {
                        route_type: 'wire',
                        x: 2.54,
                        y: 5.08,
                        width: 0.1524,
                        layer: 'top'
                    },
                    {
                        route_type: 'wire',
                        x: 10.16,
                        y: 5.08,
                        width: 0.1524,
                        layer: 'top'
                    }
                ]
            },
            {
                type: 'cad_component',
                cad_component_id: 'cad_u1',
                pcb_component_id: 'pcb_u1',
                source_component_id: 'source_u1',
                position: { x: 2.54, y: 5.08, z: 0 },
                model_step_url: 'models/chip.step'
            }
        ])
    })
}

/**
 * Verifies PCB inspection stops at a pre-aborted WebMCP boundary.
 */
test('LoadedDesignNetlistService aborts PCB inspection before work', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createPcbDocument() }
    ])
    const controller = new AbortController()
    const reason = new Error('browser cancelled PCB query')
    controller.abort(reason)

    assert.throws(
        () => service.queryPcbComponent({}, { signal: controller.signal }),
        (error) => error === reason
    )
})

test('PCB tools skip canonical schematic nets and inspect the matching board', () => {
    const sheet = Parser.parse({
        fileName: 'logic.json',
        data: JSON.stringify([
            {
                type: 'schematic_sheet',
                schematic_sheet_id: 'sheet_1',
                width: 30,
                height: 20
            },
            {
                type: 'source_net',
                source_net_id: 'net_1',
                name: 'I2C_SDA',
                member_source_group_ids: []
            }
        ])
    })
    const active = { id: 'doc-1', documentModel: sheet }
    assert.deepEqual(createService([active]).summarizePcb(), {
        error: 'No loaded PCB data is available for summarize_pcb.'
    })

    const service = createService([
        active,
        { id: 'doc-2', documentModel: createCanonicalPcbDocument() },
        { id: 'doc-3', documentModel: createPcbDocument() }
    ])
    assert.equal(service.summarizePcb().fileName, 'logic.PcbDoc')
    assert.equal(service.queryPcbComponent({ refdes: 'R1' }).refdes, 'R1')
    assert.equal(service.queryPcbNet({ net_name: 'I2C_SDA' }).pad_count, 2)
    assert.equal(service.listDesignRules().summary.rule_count, 2)
    assert.equal(service.reviewFabricationReadiness().design, 'Logic Board')
    assert.equal(
        service.summarizePcb({ design: 'doc-2' }).fileName,
        'canonical-board.json'
    )
})

test('PCB inspection joins pad aliases to net terminals and retains every physical pad', () => {
    const rows = structuredClone(createCanonicalPcbDocument().model)
    const pad = rows.find((row) => row.type === 'pcb_smtpad')
    pad.pcb_port_id = 'port_1'
    pad.port_hints = ['pin1', '1']
    pad.source_net_id = 'source_net_signal'
    rows.push(
        {
            type: 'pcb_port',
            pcb_port_id: pad.pcb_port_id,
            pcb_component_id: pad.pcb_component_id,
            source_port_id: 'source_u1_pin_1',
            x: pad.x,
            y: pad.y,
            layers: ['top']
        },
        { ...pad, pcb_smtpad_id: 'other_pad', x: pad.x + 1.5 }
    )
    const documentModel = Parser.parse({
        fileName: 'terminals.json',
        data: JSON.stringify(rows)
    })
    const service = createService([{ id: 'doc-1', documentModel }])
    assert.equal(service.summarizePcb().counts.pads, 2)
    assert.deepEqual(service.queryPcbNet({ net_name: 'SIGNAL' }).pads, [
        { refdes: 'U1', pad: '1', layer: 'top' }
    ])
    assert.deepEqual(service.queryPcbComponent({ refdes: 'U1' }).pads, [
        { pad: '1', net: 'SIGNAL' }
    ])
})

test('LoadedDesignNetlistService inspects canonical CircuitJSON PCB data', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createCanonicalPcbDocument() }
    ])

    const component = service.queryPcbComponent({ refdes: 'U1' })
    const net = service.queryPcbNet({ net_name: 'SIGNAL' })
    const summary = service.summarizePcb()
    const rules = service.listDesignRules()

    assert.equal(component.refdes, 'U1')
    assert.deepEqual(component.position_mil, { x: 100, y: 200 })
    assert.deepEqual(component.pads, [{ pad: '1', net: 'SIGNAL' }])
    assert.equal(component.model.path, 'models/chip.step')
    assert.equal(net.net, 'SIGNAL')
    assert.equal(net.pad_count, 1)
    assert.equal(net.track_count, 1)
    assert.equal(net.tracks[0].width_mil, 6)
    assert.equal(summary.board.width_mil, 1000)
    assert.equal(summary.counts.components, 1)
    assert.equal(summary.counts.layers, 2)
    assert.equal(rules.summary.rule_count, 1)
    assert.equal(rules.rules[0].constraints.minimum.value, 6)
})

/**
 * Verifies query_pcb_component returns placement, pads, and model metadata.
 */
test('LoadedDesignNetlistService queries PCB component placement', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createSchematicDocument() },
        { id: 'doc-2', documentModel: createPcbDocument() }
    ])

    assert.deepEqual(service.queryPcbComponent({ refdes: 'u1' }), {
        refdes: 'U1',
        design: 'Logic Board',
        footprint: 'MCU-FAKE-48',
        side: 'top',
        layer: 'TOP',
        position_mil: { x: 100, y: 200 },
        rotation_deg: 90,
        pads: [
            { pad: '3', net: 'PP3V3' },
            { pad: '5', net: 'I2C_SDA' }
        ],
        pad_count: 2,
        model: {
            name: 'MCU_FAKE.step',
            path: 'models/MCU_FAKE.step'
        }
    })
})

/**
 * Verifies query_pcb_net returns physical PCB membership for one net.
 */
test('LoadedDesignNetlistService queries PCB net geometry', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createSchematicDocument() },
        { id: 'doc-2', documentModel: createPcbDocument() }
    ])

    assert.deepEqual(service.queryPcbNet({ net_name: 'pp3v3' }), {
        net: 'PP3V3',
        design: 'Logic Board',
        layers: ['Bottom Layer', 'Top Layer'],
        pads: [
            { refdes: 'C1', pad: '1', layer: 'Top Layer' },
            { refdes: 'R1', pad: '1', layer: 'Bottom Layer' },
            { refdes: 'U1', pad: '3', layer: 'Top Layer' }
        ],
        pad_count: 3,
        tracks: [{ layer: 'Top Layer', width_mil: 12 }],
        track_count: 1,
        vias: [
            {
                layer: 'Top Layer',
                x_mil: 500,
                y_mil: 250,
                diameter_mil: 24,
                hole_diameter_mil: 12
            }
        ],
        via_count: 1,
        zones: [],
        zone_count: 0
    })
})

/**
 * Verifies summarize_pcb returns board, component, routing, and stackup counts.
 */
test('LoadedDesignNetlistService summarizes PCB data', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createSchematicDocument() },
        { id: 'doc-2', documentModel: createPcbDocument() }
    ])

    assert.deepEqual(service.summarizePcb(), {
        design: 'Logic Board',
        fileName: 'logic.PcbDoc',
        sourceFormat: 'altium',
        board: {
            width_mil: 1000,
            height_mil: 500,
            outline_segments: 4,
            cutouts: 0
        },
        counts: {
            components: 3,
            nets: 3,
            pads: 6,
            tracks: 2,
            vias: 1,
            zones: 1,
            layers: 3
        },
        components: {
            top: 2,
            bottom: 1,
            unknown: 0
        },
        drills: {
            pad_holes: 1,
            via_holes: 1,
            total_holes: 2
        },
        stackup: {
            layer_count: 3,
            copper_layers: 2,
            layers: ['Top Layer', 'Bottom Layer', 'Top Overlay']
        }
    })
})

/**
 * Verifies list_design_rules exposes a compact normalized rule view.
 */
test('LoadedDesignNetlistService lists PCB design rules', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createSchematicDocument() },
        { id: 'doc-2', documentModel: createPcbDocument() }
    ])

    assert.deepEqual(service.listDesignRules(), {
        design: 'Logic Board',
        summary: {
            rule_count: 2,
            enabled_rules: 1,
            disabled_rules: 1,
            categories: {
                electrical: 1,
                routing: 1
            },
            kinds: {
                clearance: 1,
                width: 1
            }
        },
        rules: [
            {
                name: 'Default Clearance',
                kind: 'clearance',
                category: 'electrical',
                enabled: true,
                priority: 1,
                scope: 'All',
                constraints: {
                    clearance: {
                        minimum: { value: 6, unit: 'mil' }
                    }
                }
            },
            {
                name: 'Signal Width',
                kind: 'width',
                category: 'routing',
                enabled: false,
                priority: 2,
                scope: "InNetClass('Default')",
                constraints: {
                    width: {
                        minimum: { value: 6, unit: 'mil' },
                        preferred: { value: 8, unit: 'mil' }
                    }
                }
            }
        ]
    })
})

/**
 * Verifies review_fabrication_readiness returns manufacturing-oriented checks.
 */
test('LoadedDesignNetlistService reviews fabrication readiness', () => {
    const service = createService([
        { id: 'doc-1', documentModel: createSchematicDocument() },
        { id: 'doc-2', documentModel: createPcbDocument() }
    ])

    assert.deepEqual(service.reviewFabricationReadiness(), {
        status: 'warning',
        design: 'Logic Board',
        summary: {
            checks: 7,
            passed: 5,
            warnings: 2,
            errors: 0
        },
        checks: [
            {
                code: 'board_outline',
                status: 'pass',
                message: 'Board outline is present.',
                evidence: {
                    width_mil: 1000,
                    height_mil: 500,
                    outline_segments: 4
                }
            },
            {
                code: 'layer_stack',
                status: 'pass',
                message: '3 PCB layers are defined.',
                evidence: {
                    layers: 3,
                    copper_layers: 2
                }
            },
            {
                code: 'drill_data',
                status: 'pass',
                message: '2 drill features are present.',
                evidence: {
                    pad_holes: 1,
                    via_holes: 1
                }
            },
            {
                code: 'footprints',
                status: 'pass',
                message: 'All PCB components have footprint metadata.',
                evidence: {
                    missing: 0
                }
            },
            {
                code: 'component_models',
                status: 'warning',
                message: '2 PCB components do not reference a 3D model.',
                refdes: ['C1', 'R1']
            },
            {
                code: 'paste_mask',
                status: 'pass',
                message: 'Pad paste/mask metadata is available.',
                evidence: {
                    pads: 6
                }
            },
            {
                code: 'silkscreen_values',
                status: 'warning',
                message:
                    'Component value text was not found for 3 PCB components.',
                refdes: ['C1', 'R1', 'U1']
            }
        ]
    })
})
