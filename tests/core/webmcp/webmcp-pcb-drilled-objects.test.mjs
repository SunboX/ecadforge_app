import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { EcadPcbInspectionModel } from '../../../src/core/ecad/EcadPcbInspectionModel.mjs'
import { WebMcpPcbInspector } from '../../../src/core/webmcp/WebMcpPcbInspector.mjs'

/** Place of the via on the fake board. */
const VIA = { x: 10, y: 5 }

/**
 * Builds the rows of a socket with two plated pins on one net each.
 * @param {number} pin Number of the pin.
 * @returns {object[]}
 */
function pinRows(pin) {
    return [
        {
            type: 'source_net',
            source_net_id: 'net_' + pin,
            name: 'LINE_' + pin,
            member_source_group_ids: []
        },
        {
            type: 'source_port',
            source_port_id: 'port_' + pin,
            source_component_id: 'source_j1',
            name: 'pin' + pin,
            pin_number: pin
        },
        {
            type: 'source_trace',
            source_trace_id: 'trace_' + pin,
            connected_source_net_ids: ['net_' + pin],
            connected_source_port_ids: ['port_' + pin]
        },
        {
            type: 'pcb_port',
            pcb_port_id: 'pcb_port_' + pin,
            pcb_component_id: 'pcb_j1',
            source_port_id: 'port_' + pin,
            x: pin * 2.54,
            y: 5,
            layers: ['top', 'bottom']
        },
        {
            type: 'pcb_plated_hole',
            pcb_plated_hole_id: 'plated_' + pin,
            pcb_component_id: 'pcb_j1',
            pcb_port_id: 'pcb_port_' + pin,
            port_hints: [String(pin)],
            shape: 'circle',
            x: pin * 2.54,
            y: 5,
            outer_diameter: 1.7,
            hole_diameter: 1,
            layers: ['top', 'bottom']
        }
    ]
}

/**
 * Builds one trace of the first net that changes its layer at the via.
 * @param {string} id Identifier of the trace.
 * @param {number} endX Where the trace ends.
 * @returns {object}
 */
function traceRow(id, endX) {
    const wire = { route_type: 'wire', width: 0.2 }
    return {
        type: 'pcb_trace',
        pcb_trace_id: id,
        source_trace_id: 'trace_1',
        route: [
            { ...wire, x: 2.54, y: 5, layer: 'top' },
            {
                route_type: 'via',
                ...VIA,
                from_layer: 'top',
                to_layer: 'bottom'
            },
            { ...wire, x: endX, y: 5, layer: 'bottom' }
        ]
    }
}

/**
 * Opens a fake board with a socket, a mounting hole, and one routed via.
 * @param {{ viaRow?: object | null, traces?: number }} [options] The via as a row of its own, and how many traces pass it.
 * @returns {{ fileName: string, documentModel: object }}
 */
function openBoard({ viaRow = {}, traces = 1 } = {}) {
    const via = {
        type: 'pcb_via',
        pcb_via_id: 'via_1',
        ...VIA,
        outer_diameter: 0.6,
        hole_diameter: 0.3,
        layers: ['top', 'bottom'],
        ...viaRow
    }
    const rows = [
        {
            type: 'pcb_board',
            pcb_board_id: 'board',
            center: { x: 10, y: 5 },
            width: 20,
            height: 10,
            thickness: 1.6,
            num_layers: 2
        },
        {
            type: 'source_component',
            source_component_id: 'source_j1',
            name: 'J1',
            ftype: 'simple_chip'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_j1',
            source_component_id: 'source_j1',
            center: { x: 3.81, y: 5 },
            width: 5,
            height: 2,
            rotation: 0,
            layer: 'top'
        },
        ...pinRows(1),
        ...pinRows(2),
        {
            type: 'pcb_plated_hole',
            pcb_plated_hole_id: 'peg',
            pcb_component_id: 'pcb_j1',
            port_hints: [],
            shape: 'circle',
            x: 7,
            y: 8,
            outer_diameter: 2,
            hole_diameter: 1.5,
            layers: ['top', 'bottom']
        },
        {
            type: 'pcb_hole',
            pcb_hole_id: 'mount',
            pcb_component_id: 'pcb_j1',
            hole_shape: 'circle',
            hole_diameter: 3.2,
            x: 17,
            y: 8
        },
        ...(viaRow ? [via] : []),
        ...Array.from({ length: traces }, (_, index) =>
            traceRow('pcb_trace_' + index, 14 + index)
        )
    ]
    return {
        fileName: 'socket.json',
        documentModel: Parser.parse({
            fileName: 'socket.json',
            data: JSON.stringify(rows)
        })
    }
}

test('plated holes of parts are pads of the board and of their part', () => {
    const board = openBoard()

    assert.equal(WebMcpPcbInspector.summarizePcb(board).counts.pads, 3)
    assert.deepEqual(
        WebMcpPcbInspector.queryPcbComponent(board, { refdes: 'J1' }).pads,
        [
            { pad: '1', net: 'LINE_1' },
            { pad: '2', net: 'LINE_2' }
        ]
    )
    const net = WebMcpPcbInspector.queryPcbNet(board, { net_name: 'LINE_2' })
    assert.deepEqual(net.pads, [{ refdes: 'J1', pad: '2' }])
    assert.equal(net.via_count, 0)
})

test('a via counts once, whether its row, a trace, or both state it', () => {
    const boards = [
        openBoard(),
        openBoard({ traces: 3 }),
        openBoard({ traces: 0, viaRow: { source_net_id: 'net_1' } }),
        openBoard({ viaRow: null }),
        openBoard({ viaRow: null, traces: 3 })
    ]

    for (const board of boards) {
        assert.equal(WebMcpPcbInspector.summarizePcb(board).counts.vias, 1)
    }
})

test('a via without a net of its own takes it from the trace that passes it', () => {
    for (const viaRow of [{}, null]) {
        const { vias } = WebMcpPcbInspector.queryPcbNet(openBoard({ viaRow }), {
            net_name: 'LINE_1'
        })
        assert.equal(vias.length, 1)
        assert.equal(Math.round(vias[0].x_mil * 0.0254), VIA.x)
    }
})

test('vias side by side stay separate', () => {
    const board = openBoard({ viaRow: { x: VIA.x + 0.4 } })

    assert.equal(WebMcpPcbInspector.summarizePcb(board).counts.vias, 2)
})

test('holes without copper count as drill holes only', () => {
    const board = openBoard()
    const drills = {
        pad_holes: 3,
        via_holes: 1,
        unplated_holes: 1,
        total_holes: 5
    }

    assert.deepEqual(WebMcpPcbInspector.summarizePcb(board).drills, drills)
    const { holes } = EcadPcbInspectionModel.resolve(board.documentModel)
    assert.deepEqual(
        holes.map(({ kind, holeDiameter }) => [
            kind,
            Math.round(holeDiameter * 2.54) / 100
        ]),
        [['hole', 3.2]]
    )

    const { total_holes: total, ...evidence } = drills
    const check = WebMcpPcbInspector.reviewFabricationReadiness(
        board
    ).checks.find(({ code }) => code === 'drill_data')
    assert.deepEqual(check.evidence, evidence)
    assert.match(check.message, new RegExp('^' + total + ' '))
})
