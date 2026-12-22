import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbDrawingFrame } from '../../src/core/PcbDrawingFrame.mjs'
import { PcbHitTestPointResolver } from '../../src/ui/PcbHitTestPointResolver.mjs'
import { PcbMeasurementActionHandler } from '../../src/ui/PcbMeasurementActionHandler.mjs'
import { PcbMeasurementRenderer } from '../../src/ui/PcbMeasurementRenderer.mjs'
import { PcbMeasurementSnapshotExporter } from '../../src/ui/PcbMeasurementSnapshotExporter.mjs'
import { PcbSelectionMarkerBoundsResolver } from '../../src/ui/PcbSelectionMarkerBoundsResolver.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'

/**
 * Creates an invented board from y 0 to 20 with a part near each long edge.
 * @param {string} [software] Program that wrote the rows.
 * @returns {object[]}
 */
function createBoard(software) {
    const part = (id, y) => [
        {
            type: 'source_component',
            source_component_id: 'source_' + id,
            ftype: 'simple_chip',
            name: id
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_' + id,
            source_component_id: 'source_' + id,
            center: { x: 5, y },
            width: 4,
            height: 2,
            rotation: 0,
            layer: 'top'
        },
        {
            type: 'pcb_smtpad',
            pcb_smtpad_id: 'pad_' + id,
            pcb_component_id: 'pcb_' + id,
            shape: 'rect',
            x: 5,
            y,
            width: 3,
            height: 1,
            layer: 'top',
            port_hints: ['1']
        }
    ]
    const rows = [
        ...(software
            ? [
                  {
                      type: 'source_project_metadata',
                      software_used_string: software
                  }
              ]
            : []),
        {
            type: 'pcb_board',
            pcb_board_id: 'board',
            center: { x: 15, y: 10 },
            width: 30,
            height: 20,
            thickness: 1.6,
            num_layers: 2,
            material: 'fr4'
        },
        ...part('U1', 17),
        ...part('U2', 3)
    ]
    return Object.assign(rows, {
        fileName: 'board.json',
        kind: 'pcb',
        sourceFormat: 'circuitjson'
    })
}

/**
 * Presents rendered markup as the SVG node of the page.
 * @param {string} markup SVG markup.
 * @returns {{ getAttribute: (name: string) => string | null }}
 */
function svgNode(markup) {
    return {
        getAttribute: (name) =>
            markup.match(
                new RegExp('<svg\\b[^>]*pcb-svg[^>]*\\s' + name + '="([^"]*)"')
            )?.[1] ?? null
    }
}

test('a click on a drawn part hits this part in both directions of y', () => {
    for (const [software, drawnY] of [
        ['', { U1: 3, U2: 17 }],
        ['KiCad', { U1: 17, U2: 3 }],
        ['Altium Designer', { U1: 17, U2: 3 }]
    ]) {
        const board = createBoard(software)
        const markup = PcbViewRenderer.render(board, 'top')

        for (const reference of ['U1', 'U2']) {
            const point = PcbHitTestPointResolver.resolve(
                board,
                svgNode(markup),
                { x: 5, y: drawnY[reference] }
            )
            const [hit] = EcadRendererService.hitTestPcb(board, point, {
                side: 'top'
            })
            const marker = PcbSelectionMarkerBoundsResolver.resolve(
                PcbViewRenderer.render(board, 'top', null, [], [], reference),
                reference
            )

            assert.equal(hit?.componentKey, reference, software)
            assert.ok(
                Math.abs(marker.y + marker.height / 2 - drawnY[reference]) < 1,
                software + ' ' + reference
            )
        }
    }
})

test('measured bounds lie on the drawn part and keep the values of the board', () => {
    const board = createBoard()
    const measurement = {
        tool: 'bounds',
        mode: '',
        start: { x: 2, y: 16 },
        end: { x: 8, y: 18 }
    }
    const markup = PcbMeasurementRenderer.injectOverlay(
        EcadRendererService.renderPcb(board, { side: 'top' }),
        measurement,
        board
    )

    assert.match(
        markup,
        /pcb-measurement-overlay__bounds" x="2" y="2" width="6" height="2"/
    )
    assert.match(markup, /measure-mark="2 4"[^>]*><circle class="[^"]*handle"/)
    assert.match(
        markup,
        /minX: 2\.00 mm, minY: 16\.00 mm, maxX: 8\.00 mm, maxY: 18\.00 mm/
    )
    assert.match(
        PcbMeasurementSnapshotExporter.clippedSvgMarkup(markup, {
            minX: 2,
            minY: 16,
            maxX: 8,
            maxY: 18
        }),
        /viewBox="2 2 6 2"/
    )
})

test('a clipping is taken from a drawing of any size', () => {
    // A character outside of Latin-1 takes another path in the engine.
    const drawing = `<metadata>\u03a9${'{"net":"NEUTRAL"},'.repeat(700_000)}</metadata>`
    const clipped = PcbMeasurementSnapshotExporter.clippedSvgMarkup(
        `<section><svg class="icon"></svg><svg class="view pcb-svg" viewBox="0 0 9 9">${drawing}</svg></section>`,
        { minX: 2, minY: 3, maxX: 8, maxY: 7 }
    )

    // Compared as a whole, a difference would print megabytes.
    assert.ok(
        clipped ===
            `<svg xmlns="http://www.w3.org/2000/svg" class="view pcb-svg" viewBox="2 3 6 4">${drawing}</svg>`
    )
})

test('distances and snap targets follow the drawing', () => {
    const board = createBoard()
    const markup = PcbMeasurementRenderer.injectOverlay(
        EcadRendererService.renderPcb(board, { side: 'top' }),
        {
            tool: 'distance',
            mode: 'distance',
            start: { x: 5, y: 17 },
            end: { x: 5, y: 3 }
        },
        board
    )

    assert.match(markup, /data-pcb-measurement-distance="14"/)
    assert.match(markup, /overlay__line" x1="5" y1="3" x2="5" y2="17"/)
    assert.match(
        markup,
        /measure-mark="3\.5 2\.5"[^>]*><circle class="[^"]*snap-target"/
    )
})

test('selecting measured bounds finds the parts inside them', () => {
    const selected = []
    PcbMeasurementActionHandler.handle(
        {
            action: 'select',
            bounds: { minX: 2, minY: 16, maxX: 8, maxY: 18 }
        },
        {
            documentModel: createBoard(),
            side: 'top',
            emitComponent: (candidate) => selected.push(candidate?.componentKey)
        }
    )

    assert.deepEqual(selected, ['U1'])
})

test('the drawing frame converts points and bounds in both directions', () => {
    const ySum = PcbDrawingFrame.ySum('<svg class="a" data-pcb-y-sum="20">')
    const bounds = { x: 1, y: 2, width: 3, height: 4 }

    assert.equal(ySum, 20)
    assert.deepEqual(PcbDrawingFrame.point({ x: 1, y: 2 }, ySum), {
        x: 1,
        y: 18
    })
    assert.deepEqual(PcbDrawingFrame.bounds(bounds, ySum), {
        x: 1,
        y: 14,
        width: 3,
        height: 4
    })
    assert.deepEqual(
        PcbDrawingFrame.bounds(PcbDrawingFrame.bounds(bounds, ySum), ySum),
        bounds
    )
    assert.equal(PcbDrawingFrame.ySum('<svg class="a">'), null)
    assert.equal(PcbDrawingFrame.ySum(null), null)
    assert.equal(PcbDrawingFrame.bounds(bounds, null), bounds)
})
