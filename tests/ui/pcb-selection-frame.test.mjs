import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

/**
 * Reads an invented KiCad board with one part at 120, 100. The board reaches
 * from x 100 to 150, so x turns into 250 - x on the bottom.
 * @param {string} pads Pads of the part.
 * @param {{ side?: 'F' | 'B', rotation?: number }} [place] Side and angle of the part.
 * @returns {object}
 */
function readKicadBoard(pads, { side = 'F', rotation = 0 } = {}) {
    const text = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "NET_A") (net 2 "NET_B")
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (footprint "BOX" (layer "${side}.Cu") (at 120 100 ${rotation})
  (property "Reference" "R3" (at 0 -9) (layer "${side}.SilkS"))
  ${pads.replaceAll('SIDE', side)}))`

    return EcadParserService.parseArrayBuffer(
        'made/board.kicad_pcb',
        new TextEncoder().encode(text).buffer
    )
}

/**
 * Writes two pads of a KiCad part, one on each side of its origin.
 * @param {number} height Height of the pads, which are 3 wide.
 * @param {number} rotation Angle of the part, which pads state as well.
 * @returns {string}
 */
function createKicadPads(height, rotation = 0) {
    return [
        ['1', -2, 'NET_A'],
        ['2', 2, 'NET_B']
    ]
        .map(
            ([name, x, net], index) =>
                `(pad "${name}" smd rect (at ${x} 0 ${rotation}) (size 3 ${height}) (layers "SIDE.Cu") (net ${index + 1} "${net}"))`
        )
        .join('\n')
}

/**
 * Checks that the frame of a selected part surrounds its pads with the same
 * margin on all four sides.
 * @param {object} board Loaded board.
 * @param {'top' | 'bottom'} side Shown side.
 * @param {string} key Component key.
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} pads Area of the drawn pads.
 * @returns {void}
 */
function assertFrameAroundPads(board, side, key, pads) {
    const html = String(PcbViewRenderer.render(board, side, null, [], [], key))
    const frame =
        /<g class="pcb-component-selection-marker"([^>]*)><rect class="[^"]*__outline" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/.exec(
            html
        )
    assert.ok(frame, 'a frame is drawn')
    assert.doesNotMatch(frame[1], /transform=/)

    const [x, y, width, height] = frame.slice(2).map(Number)
    const margins = [
        pads.minX - x,
        pads.minY - y,
        x + width - pads.maxX,
        y + height - pads.maxY
    ]
    const span = Math.max(pads.maxX - pads.minX, pads.maxY - pads.minY)
    const text = `margins ${margins.join(', ')}`

    assert.ok(Math.min(...margins) >= span * 0.099, text)
    assert.ok(Math.max(...margins) <= span * 0.2, text)
    assert.ok(Math.max(...margins) - Math.min(...margins) < span * 0.001, text)
}

test('the selection frame surrounds all pads of a KiCad part on both sides', () => {
    const pads = createKicadPads(3)

    assertFrameAroundPads(readKicadBoard(pads), 'top', 'R3', {
        minX: 116.5,
        minY: 98.5,
        maxX: 123.5,
        maxY: 101.5
    })
    assertFrameAroundPads(readKicadBoard(pads, { side: 'B' }), 'bottom', 'R3', {
        minX: 126.5,
        minY: 98.5,
        maxX: 133.5,
        maxY: 101.5
    })
})

test('the selection frame follows the pads of a turned KiCad part', () => {
    // Pads of 3 x 1 at 30 degrees reach 1.549 and 1.183 from their centers,
    // which lie 1.732 and 1 beside the origin of the part.
    const pads = createKicadPads(1, 30)
    const reach = { x: 3.2811, y: 2.183 }

    for (const [layer, side, x] of [
        ['F', 'top', 120],
        ['B', 'bottom', 130]
    ]) {
        assertFrameAroundPads(
            readKicadBoard(pads, { side: layer, rotation: 30 }),
            side,
            'R3',
            {
                minX: x - reach.x,
                minY: 100 - reach.y,
                maxX: x + reach.x,
                maxY: 100 + reach.y
            }
        )
    }
})

test('the selection frame surrounds KiCad pads with shapes of their own', () => {
    const pad = (rotation, primitives) =>
        `(pad "1" smd custom (at 0 0 ${rotation}) (size 0.2 0.2) (layers "F.Cu") (net 1 "NET_A") (options (clearance outline) (anchor rect)) (primitives ${primitives}))`
    const area =
        '(gr_poly (pts (xy -1 -1) (xy 6 -1) (xy 6 2) (xy -1 2)) (width 0) (fill yes))'

    assertFrameAroundPads(readKicadBoard(pad(0, area)), 'top', 'R3', {
        minX: 119,
        minY: 99,
        maxX: 126,
        maxY: 102
    })
    // A quarter turn to the left takes x to -y.
    assertFrameAroundPads(
        readKicadBoard(pad(90, area), { rotation: 90 }),
        'top',
        'R3',
        { minX: 119, minY: 94, maxX: 122, maxY: 101 }
    )
    // The width of a line is part of the pad.
    assertFrameAroundPads(
        readKicadBoard(
            pad(
                0,
                '(gr_line (start 0 0) (end 4 0) (stroke (width 2) (type solid)))'
            )
        ),
        'top',
        'R3',
        { minX: 119, minY: 99, maxX: 125, maxY: 101 }
    )
})

test('the selection frame surrounds all pads of an Altium part on both sides', () => {
    const size = [60, 120]
    const pad = (name, x, y, isRound) => ({
        name,
        x,
        y,
        isRound,
        rotation: 30,
        sizes: [size, size, size]
    })
    const part = (designator, x, y, side) => ({
        designator,
        footprint: 'BOX',
        side,
        pads: [pad('1', x - 80, y, false), pad('2', x + 80, y, true)]
    })
    const board = EcadParserService.parseArrayBuffer(
        'made/board.PcbDoc',
        createNativePcbBuffer(
            [part('U1', 400, 300, 'top'), part('U2', 1500, 700, 'bottom')],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 2000, y: 0 },
                    { x: 2000, y: 1000 },
                    { x: 0, y: 1000 }
                ]
            }
        )
    )

    // The square pad reaches 55.98 and 66.96 from its center, the round one
    // 45 along x. The drawing counts y down, and x turns into 2000 - x on
    // the bottom.
    assertFrameAroundPads(board, 'top', 'U1', {
        minX: 320 - 55.98,
        minY: 700 - 66.96,
        maxX: 480 + 45,
        maxY: 700 + 66.96
    })
    assertFrameAroundPads(board, 'bottom', 'U2', {
        minX: 420 - 45,
        minY: 300 - 66.96,
        maxX: 580 + 55.98,
        maxY: 300 + 66.96
    })
})

test('the selection frame surrounds all pads of a CircuitJSON part on both sides', () => {
    for (const side of ['top', 'bottom']) {
        const part = { pcb_component_id: 'part' }
        const rows = [
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 0, y: 0 },
                width: 40,
                height: 30,
                thickness: 1.6,
                num_layers: 2,
                material: 'fr4'
            },
            {
                type: 'source_component',
                source_component_id: 'source',
                name: 'R3',
                ftype: 'simple_resistor',
                resistance: 1000
            },
            {
                type: 'pcb_component',
                ...part,
                source_component_id: 'source',
                center: { x: 0, y: 0 },
                width: 11,
                height: 4,
                rotation: 0,
                layer: side
            },
            {
                type: 'pcb_smtpad',
                pcb_smtpad_id: 'square',
                ...part,
                shape: 'rect',
                x: -4,
                y: 0,
                width: 3,
                height: 3,
                layer: side,
                port_hints: ['1']
            },
            {
                type: 'pcb_smtpad',
                pcb_smtpad_id: 'turned',
                ...part,
                shape: 'rotated_rect',
                x: 0,
                y: 0,
                width: 4,
                height: 1,
                ccw_rotation: 90,
                layer: side,
                port_hints: ['2']
            },
            {
                type: 'pcb_plated_hole',
                pcb_plated_hole_id: 'drilled',
                ...part,
                shape: 'circle',
                x: 4,
                y: 0,
                outer_diameter: 3,
                hole_diameter: 1,
                layers: ['top', 'bottom'],
                port_hints: ['3']
            }
        ]
        const board = EcadParserService.parseArrayBuffer(
            'made/board.circuit.json',
            new TextEncoder().encode(JSON.stringify(rows)).buffer
        )

        assertFrameAroundPads(board, side, 'R3', {
            minX: -5.5,
            minY: -2,
            maxX: 5.5,
            maxY: 2
        })
    }
})
