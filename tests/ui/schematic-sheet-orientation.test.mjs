import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicDrawingFrame } from '../../src/core/SchematicDrawingFrame.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { FakeSchematicRows as Rows } from '../helpers/FakeSchematicRows.mjs'
import { SchematicAreaProbe as Probe } from '../helpers/SchematicAreaProbe.mjs'

const Y_SUM = ' data-schematic-y-sum="300"'

/**
 * Builds an invented sheet with parts of different height and one net.
 * @returns {object[]} Rows that count `y` down the sheet.
 */
function createRows() {
    return [
        ...Rows.component('U1', [{ id: 'chip', x: 80, y: 60 }]),
        Rows.rect('chip', 80, 40, 80, 60),
        ...Rows.pin('U1', 1, 80, 50, 'left', { pin_length: 20 }),
        ...Rows.pin('U1', 2, 120, 40, 'up', { pin_length: 10 }),
        ...Rows.pin('U1', 3, 120, 100, 'down', { pin_length: 30 }),
        ...Rows.component('R1', [{ id: 'resistor', x: 220, y: 200 }]),
        Rows.line('resistor', [220, 200], [220, 240], 2),
        Rows.line('resistor', [220, 240], [230, 250], 2),
        ...Rows.component('T1', [{ id: 'note', x: 300, y: 80 }]),
        Rows.text('note', 'LABEL', 300, 80, { anchor: 'top_left' }),
        {
            type: 'source_net',
            source_net_id: 'net_1',
            name: 'SIGNAL',
            member_source_group_ids: []
        },
        {
            type: 'source_trace',
            source_trace_id: 'trace_1',
            connected_source_net_ids: ['net_1'],
            connected_source_port_ids: []
        },
        {
            type: 'schematic_trace',
            schematic_trace_id: 'wire_1',
            source_trace_id: 'trace_1',
            junctions: [],
            edges: [
                { from: { x: 120, y: 130 }, to: { x: 120, y: 200 } },
                { from: { x: 120, y: 200 }, to: { x: 220, y: 200 } }
            ]
        }
    ]
}

/**
 * Verifies the drawing, all click areas, the selection frame and the nets of a
 * sheet that counts `y` up match those of the same sheet that counts it down.
 */
test('a sheet that counts y up is shown and picked like one that counts it down', () => {
    for (const selection of [['U1'], ['R1'], ['T1'], ['', 'SIGNAL']]) {
        const down = SchematicViewRenderer.render(
            Rows.document(createRows()),
            ...selection
        )
        const up = SchematicViewRenderer.render(
            Rows.foreignDocument(createRows()),
            ...selection
        )

        assert.ok(!down.includes(Y_SUM))
        assert.ok(up.includes(Y_SUM))
        assert.equal(up.replace(Y_SUM, ''), down)
    }
})

/**
 * Verifies clicks and frames meet the drawn symbol, not its mirrored place.
 */
test('clicks on a sheet that counts y up meet the drawn part', () => {
    const markup = SchematicViewRenderer.render(
        Rows.foreignDocument(createRows()),
        'U1',
        'SIGNAL'
    )

    Probe.assertCovered(markup, 'U1', [60, 30, 160, 130])
    Probe.assertFramed(Probe.frames(markup)[0], [60, 30, 160, 130])
    Probe.assertCovered(markup, 'R1', [219, 199, 231, 251])
    assert.equal(Probe.pick(markup, 120, 230), '')
    assert.match(markup, /<rect [^>]*x="80" y="40" width="80" height="60"/)
    assert.match(
        markup,
        /class="schematic-net-highlight"[\s\S]*d="M120 130 L120 200"/
    )
})

/**
 * Verifies the frame of a drawing is read from its root only.
 */
test('a drawing states how its points relate to the sheet', () => {
    const rows = [{ type: 'schematic_line', x1: 0, y1: 1, x2: 2, y2: 3 }]
    const read = (markup) => SchematicDrawingFrame.ySum(markup)

    assert.equal(read('<div><svg class="a"' + Y_SUM + '></svg></div>'), 300)
    assert.equal(read('<svg data-schematic-y-sum="0"></svg>'), 0)
    assert.equal(read('<svg data-schematic-y-sum=""></svg>'), null)
    assert.equal(read('<svg></svg><p' + Y_SUM + '></p>'), null)
    assert.equal(read(undefined), null)
    assert.equal(SchematicDrawingFrame.rows('<svg></svg>', rows), rows)
    assert.deepEqual(
        SchematicDrawingFrame.rows('<svg' + Y_SUM + '></svg>', rows)[0],
        { type: 'schematic_line', x1: 0, y1: 299, x2: 2, y2: 297 }
    )
})
