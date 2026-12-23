import assert from 'node:assert/strict'
import test from 'node:test'

import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SimulationDocumentRows } from '../../src/core/simulation/SimulationDocumentRows.mjs'

/**
 * Builds made-up rows of a board with one simulated regulator.
 * @returns {object[]}
 */
function createSimulatedBoardRows() {
    return [
        {
            type: 'pcb_board',
            pcb_board_id: 'board_1',
            center: { x: 0, y: 0 },
            width: 10,
            height: 10,
            thickness: 1.6,
            num_layers: 2,
            material: 'fr4'
        },
        {
            type: 'source_component',
            source_component_id: 'part_source',
            ftype: 'simple_voltage_source',
            name: 'V1',
            voltage: 5
        },
        {
            type: 'source_component',
            source_component_id: 'part_chip',
            ftype: 'simple_chip',
            name: 'U1'
        },
        {
            type: 'source_port',
            source_port_id: 'port_plus',
            source_component_id: 'part_source',
            name: 'pin1',
            pin_number: 1
        },
        {
            type: 'source_port',
            source_port_id: 'port_minus',
            source_component_id: 'part_source',
            name: 'pin2',
            pin_number: 2
        },
        {
            type: 'source_port',
            source_port_id: 'port_out',
            source_component_id: 'part_chip',
            name: 'VOUT',
            pin_number: 3
        },
        {
            type: 'source_net',
            source_net_id: 'net_ground',
            name: 'GND',
            member_source_group_ids: []
        },
        {
            type: 'simulation_experiment',
            simulation_experiment_id: 'experiment_1',
            name: 'Startup',
            experiment_type: 'spice_transient_analysis'
        },
        {
            type: 'simulation_voltage_source',
            simulation_voltage_source_id: 'source_1',
            voltage: 5,
            positive_source_port_id: 'port_plus',
            negative_source_port_id: 'port_minus'
        },
        {
            type: 'simulation_voltage_probe',
            simulation_voltage_probe_id: 'probe_1',
            signal_input_source_port_id: 'port_out'
        },
        {
            type: 'simulation_spice_subcircuit',
            simulation_spice_subcircuit_id: 'model_1',
            source_component_id: 'part_chip',
            spice_pin_to_source_port_map: { OUT: 'port_out', IN: 'port_plus' },
            subcircuit_source: '.SUBCKT REG IN OUT\n.ENDS'
        },
        {
            type: 'simulation_transient_voltage_graph',
            simulation_transient_voltage_graph_id: 'graph_1',
            simulation_experiment_id: 'experiment_1',
            name: 'VOUT',
            voltage_levels: [0, 1.2, 3.3],
            timestamps_ms: [0, 1, 2],
            start_time_ms: 0,
            end_time_ms: 2,
            time_per_step: 1
        }
    ]
}

/**
 * Parses made-up rows as the app reads an opened CircuitJSON file.
 * @param {object[]} rows CircuitJSON rows.
 * @returns {Promise<object>}
 */
async function openRows(rows) {
    const bytes = new TextEncoder().encode(JSON.stringify(rows))
    return await EcadParserService.parseArrayBuffer(
        'simulated.circuit.json',
        bytes.buffer
    )
}

/**
 * Verifies an opened file gives its own simulation rows.
 */
test('SimulationDocumentRows finds the simulation of an opened document', async () => {
    const rows = SimulationDocumentRows.resolve(
        await openRows(createSimulatedBoardRows())
    )

    assert.deepEqual(
        [
            rows.experiments,
            rows.sources,
            rows.probes,
            rows.spiceSubcircuits,
            rows.scopeTraces,
            rows.graphs
        ].map((list) => list.length),
        [1, 1, 1, 1, 0, 1]
    )
})

/**
 * Verifies rows are named after the parts, pins and nets they point to.
 */
test('SimulationDocumentRows names sources, probes and models by their parts', async () => {
    const rows = SimulationDocumentRows.resolve(
        await openRows(createSimulatedBoardRows())
    )

    // Both ends of the source belong to the part that stands for it.
    assert.equal(SimulationDocumentRows.title(rows.sources[0], rows), 'V1')
    assert.deepEqual(SimulationDocumentRows.ends(rows.sources[0], rows), [
        'V1.1',
        'V1.2'
    ])
    assert.equal(SimulationDocumentRows.title(rows.probes[0], rows), 'probe_1')
    assert.deepEqual(SimulationDocumentRows.ends(rows.probes[0], rows), [
        'U1.VOUT'
    ])
    assert.equal(
        SimulationDocumentRows.title(rows.spiceSubcircuits[0], rows),
        'U1'
    )
    assert.deepEqual(
        SimulationDocumentRows.modelPins(rows.spiceSubcircuits[0], rows),
        {
            pins: ['OUT', 'IN'],
            mappings: [
                { pin: 'OUT', target: 'U1.VOUT' },
                { pin: 'IN', target: 'V1.1' }
            ]
        }
    )
})

/**
 * Verifies both ends of a source can be nets, and unknown ids stay visible.
 */
test('SimulationDocumentRows reads net ends and keeps unknown ids', () => {
    const source = {
        type: 'simulation_current_source',
        simulation_current_source_id: 'source_2',
        is_dc_source: false,
        terminal1_source_port_id: 'port_unknown',
        terminal2_source_net_id: 'net_ground'
    }
    const rows = SimulationDocumentRows.resolve([
        ...createSimulatedBoardRows(),
        source
    ])

    assert.deepEqual(SimulationDocumentRows.ends(source, rows), [
        'port_unknown',
        'GND'
    ])
    assert.equal(SimulationDocumentRows.title(source, rows), 'source_2')
})

/**
 * Verifies the same row in both lists of a worker result counts once.
 */
test('SimulationDocumentRows counts rows of worker results once', () => {
    const graph = createSimulatedBoardRows().at(-1)
    const rows = SimulationDocumentRows.resolve({
        simulationCircuitJson: [graph],
        simulationResultCircuitJson: [{ ...graph }]
    })

    assert.equal(rows.graphs.length, 1)
})

/**
 * Verifies documents without a simulation give empty lists.
 */
test('SimulationDocumentRows stays empty without a simulation', async () => {
    const plain = createSimulatedBoardRows().filter(
        (row) => !row.type.startsWith('simulation_')
    )

    for (const source of [null, {}, [], plain, await openRows(plain)]) {
        const rows = SimulationDocumentRows.resolve(source)
        assert.equal(
            rows.experiments.length + rows.sources.length + rows.graphs.length,
            0
        )
        assert.equal(rows.names.size, 0)
    }
})
