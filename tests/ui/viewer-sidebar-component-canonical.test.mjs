import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { PcbComponentSelectionModel } from '../../src/core/PcbComponentSelectionModel.mjs'
import { ViewerSidebarComponentRenderer } from '../../src/ui/ViewerSidebarComponentRenderer.mjs'

test('canonical PCB components render and participate in shared selection', () => {
    const documentModel = Parser.parse({
        fileName: 'board.json',
        data: JSON.stringify([
            {
                type: 'source_component',
                source_component_id: 'source_r1',
                name: 'R1',
                ftype: 'simple_resistor',
                resistance: '10k'
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'pcb_r1',
                source_component_id: 'source_r1',
                center: { x: 1, y: 2 },
                width: 2,
                height: 1,
                rotation: 0,
                layer: 'bottom'
            }
        ])
    })
    const html = ViewerSidebarComponentRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }]
        },
        (key) => key
    )

    assert.match(html, /sidebar\.footprints/)
    assert.match(html, /data-component-group="back"/)
    assert.match(html, /data-pcb-component-key="R1"/)
    assert.match(html, /viewer-sidebar__component-value">10k/)
    assert.equal(
        PcbComponentSelectionModel.resolveSelectedComponentSide(
            documentModel,
            'R1'
        ),
        'bottom'
    )
    assert.equal(
        PcbComponentSelectionModel.documentHasComponentKey(documentModel, 'R1'),
        true
    )
})

test('board parts that share a reference show their own values', () => {
    const parts = [
        ['a', 'MARK', '1k'],
        ['b', 'MARK', '22k'],
        ['c', 'R1', '47k']
    ]
    const documentModel = Parser.parse({
        fileName: 'board.json',
        data: JSON.stringify(
            parts.flatMap(([id, name, value], index) => [
                {
                    type: 'source_component',
                    source_component_id: 'source_' + id,
                    name,
                    ftype: 'simple_chip',
                    display_value: value
                },
                {
                    type: 'pcb_component',
                    pcb_component_id: 'pcb_' + id,
                    source_component_id: 'source_' + id,
                    center: { x: 5 * index, y: 2 },
                    width: 2,
                    height: 1,
                    rotation: 0,
                    layer: 'top'
                }
            ])
        )
    })
    const html = ViewerSidebarComponentRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }]
        },
        (key) => key
    )

    assert.deepEqual(
        [...html.matchAll(/viewer-sidebar__component-value">([^<]*)</g)]
            .map(([, value]) => value)
            .sort(),
        ['1k', '22k', '47k']
    )
})

test('the list of a sheet shows the symbols of its parts, not their kind', () => {
    const documentModel = Parser.parse({
        fileName: 'sheet.json',
        data: JSON.stringify(
            [
                ['U1', { symbol_name: 'EVEN_GATE' }],
                ['U2', {}]
            ].flatMap(([name, drawn]) => [
                {
                    type: 'source_component',
                    source_component_id: 'source_' + name,
                    name,
                    ftype: 'simple_chip'
                },
                {
                    type: 'schematic_component',
                    schematic_component_id: 'schematic_' + name,
                    source_component_id: 'source_' + name,
                    center: { x: 1, y: 2 },
                    size: { width: 4, height: 3 },
                    ...drawn
                }
            ])
        )
    })
    const html = ViewerSidebarComponentRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }]
        },
        (key) => key
    )

    assert.deepEqual(
        [...html.matchAll(/viewer-sidebar__component-detail">([^<]*)</gu)].map(
            (match) => match[1]
        ),
        ['EVEN_GATE', '-']
    )
    assert.doesNotMatch(html, />simple_chip</)
})
