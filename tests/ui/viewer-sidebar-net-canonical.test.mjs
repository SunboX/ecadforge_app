import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { ViewerSidebarNetRenderer } from '../../src/ui/ViewerSidebarNetRenderer.mjs'

test('canonical source nets render and participate in shared selection', () => {
    const documentModel = Parser.parse({
        fileName: 'sheet.json',
        data: JSON.stringify([
            {
                type: 'source_net',
                source_net_id: 'source_net_power',
                name: 'POWER',
                member_source_group_ids: []
            }
        ])
    })
    const html = ViewerSidebarNetRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            selectedNets: { 'doc-1': 'POWER' }
        },
        (key) => key
    )

    assert.match(html, /data-pcb-net-key="POWER"/)
    assert.match(html, /aria-pressed="true"/)
    assert.equal(
        NetSelectionModel.documentHasNetKey(documentModel, 'power'),
        true
    )
})

test('canonical schematic nets show how many pins they connect', () => {
    assert.deepEqual(
        netDetails([
            component('U1'),
            port('U1', 1),
            port('U1', 2),
            port('U1', 3),
            component('R1'),
            port('R1', 1),
            net('SUPPLY'),
            trace('SUPPLY', [['U1', 1]]),
            trace('SUPPLY', [
                ['U1', 1],
                ['U1', 2],
                ['R1', 1]
            ]),
            net('SINGLE'),
            trace('SINGLE', [['U1', 3]]),
            net('FRAME'),
            trace('FRAME', []),
            schematicText()
        ]),
        { FRAME: '0 pins', SINGLE: '1 pin', SUPPLY: '3 pins' }
    )
})

test('canonical nets of one name count every pin once', () => {
    assert.deepEqual(
        netDetails([
            component('U1'),
            port('U1', 1),
            port('U1', 2),
            { ...net('SHARED'), source_net_id: 'net_first' },
            { ...net('SHARED'), source_net_id: 'net_second' },
            trace('first', [['U1', 1]]),
            trace('second', [
                ['U1', 1],
                ['U1', 2]
            ]),
            schematicText()
        ]),
        { SHARED: '2 pins' }
    )
})

test('canonical board nets show no pin count', () => {
    assert.deepEqual(
        netDetails([
            component('U1'),
            port('U1', 1),
            net('SUPPLY'),
            trace('SUPPLY', [['U1', 1]]),
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 0, y: 0 },
                width: 10,
                height: 10,
                thickness: 1.6,
                num_layers: 2,
                material: 'fr4'
            }
        ]),
        { SUPPLY: '' }
    )
})

/**
 * Renders the net list of a canonical document and reads its rows.
 * @param {object[]} elements CircuitJSON elements.
 * @returns {Record<string, string>} Detail text by net name.
 */
function netDetails(elements) {
    const html = ViewerSidebarNetRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel: Parser.parse({
                fileName: 'sheet.json',
                data: JSON.stringify(elements)
            }),
            selectedNets: {}
        },
        (key) => key
    )

    return Object.fromEntries(
        html
            .split('data-pcb-net-key="')
            .slice(1)
            .map((row) => [
                row.slice(0, row.indexOf('"')),
                row.match(/viewer-sidebar__net-detail">([^<]*)</)?.[1] || ''
            ])
    )
}

/**
 * Builds a source component.
 * @param {string} name Reference designator.
 * @returns {object}
 */
function component(name) {
    return {
        type: 'source_component',
        source_component_id: 'component_' + name,
        name,
        ftype: 'simple_chip'
    }
}

/**
 * Builds a source port.
 * @param {string} name Reference designator.
 * @param {number} pinNumber Pin number.
 * @returns {object}
 */
function port(name, pinNumber) {
    return {
        type: 'source_port',
        source_port_id: 'port_' + name + '_' + pinNumber,
        source_component_id: 'component_' + name,
        name: 'PIN',
        pin_number: pinNumber
    }
}

/**
 * Builds a source net.
 * @param {string} name Net name.
 * @returns {object}
 */
function net(name) {
    return {
        type: 'source_net',
        source_net_id: 'net_' + name,
        name,
        member_source_group_ids: []
    }
}

/**
 * Builds a source trace.
 * @param {string} netName Net name.
 * @param {[string, number][]} pins Connected pins.
 * @returns {object}
 */
function trace(netName, pins) {
    return {
        type: 'source_trace',
        source_trace_id: 'trace_' + netName + '_' + pins.length,
        connected_source_net_ids: ['net_' + netName],
        connected_source_port_ids: pins.map(
            ([name, pinNumber]) => 'port_' + name + '_' + pinNumber
        )
    }
}

/**
 * Builds a text that makes the document a schematic.
 * @returns {object}
 */
function schematicText() {
    return {
        type: 'schematic_text',
        schematic_text_id: 'text',
        text: 'Sheet',
        position: { x: 0, y: 0 },
        rotation: 0,
        anchor: 'center',
        font_size: 1,
        color: '#000000'
    }
}
