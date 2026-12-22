import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'

/**
 * Reads an invented KiCad board with one part at 120, 100. The copper of its
 * only pad lies beside the hole.
 * @param {{ side?: 'F' | 'B', rotation?: number }} [place] Side and angle of the part.
 * @returns {object}
 */
function readKicadBoard({ side = 'F', rotation = 0 } = {}) {
    return parse(
        'made/board.kicad_pcb',
        `(kicad_pcb (version 20240108) (generator "pcbnew")
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "NET_A")
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (footprint "MADE" (layer "${side}.Cu") (at 120 100 ${rotation})
  (property "Reference" "U3" (at 0 -9) (layer "${side}.SilkS"))
  (pad "1" thru_hole rect (at 0 0 ${rotation}) (size 4 2) (drill 0.8 (offset 1.5 0))
   (layers "*.Cu" "*.Mask") (net 1 "NET_A"))))`
    )
}

/**
 * Reads an invented CircuitJSON board whose hole lies beside the middle of its pad.
 * @returns {object}
 */
function readCircuitJsonBoard() {
    return parse(
        'made.circuit.json',
        JSON.stringify([
            {
                type: 'pcb_board',
                pcb_board_id: 'board_1',
                center: { x: 0, y: 0 },
                width: 30,
                height: 20,
                thickness: 1.6,
                num_layers: 2
            },
            {
                type: 'pcb_plated_hole',
                pcb_plated_hole_id: 'hole_1',
                shape: 'circular_hole_with_rect_pad',
                hole_shape: 'circle',
                pad_shape: 'rect',
                x: 5,
                y: 4,
                hole_diameter: 0.8,
                rect_pad_width: 4,
                rect_pad_height: 2,
                hole_offset_x: -1.5,
                hole_offset_y: 0.5,
                layers: ['top', 'bottom'],
                port_hints: ['1']
            }
        ])
    )
}

/**
 * Opens a file.
 * @param {string} name File name.
 * @param {string} text Content.
 * @returns {object}
 */
function parse(name, text) {
    return EcadParserService.parseArrayBuffer(
        name,
        new TextEncoder().encode(text).buffer
    )
}

/**
 * Finds the first drawn element of a class.
 * @param {object} board Loaded board.
 * @param {string} className Class.
 * @param {'top' | 'bottom'} side Shown side.
 * @returns {string}
 */
function drawn(board, className, side) {
    const pattern = new RegExp(`<\\w+ [^>]*?class="${className}[" ][^>]*>`)
    return pattern.exec(String(PcbViewRenderer.render(board, side)))?.[0] || ''
}

/**
 * Tells whether a click selects the part.
 * @param {object} board Loaded board.
 * @param {number} x Place from the part in the file, to the right.
 * @param {number} y Place from the part in the file, downwards.
 * @param {'top' | 'bottom'} side Shown side.
 * @returns {boolean}
 */
function meets(board, x, y, side) {
    return EcadRendererService.hitTestPcb(
        board,
        { x: 120 + x, y: 100 + y },
        { side }
    ).some(({ type }) => type === 'pad')
}

test('holes of KiCad boards stay in place and the copper lies beside them', () => {
    for (const [place, side] of [
        [{}, 'top'],
        [{ side: 'B' }, 'bottom']
    ]) {
        const board = readKicadBoard(place)

        assert.match(
            drawn(board, 'pcb-pad-drill', side),
            / cx="120" cy="100" r="0\.4"/
        )
        assert.match(drawn(board, 'pcb-pad', side), / x="119\.5" y="99" /)
        assert.equal(meets(board, 3.3, 0, side), true)
        assert.equal(meets(board, -1.2, 0, side), false)
    }
})

test('the copper beside a hole turns with its KiCad part', () => {
    // A quarter turn counter-clockwise leads from right to up.
    const board = readKicadBoard({ rotation: 90 })

    assert.match(drawn(board, 'pcb-pad-drill', 'top'), / cx="120" cy="100" /)
    assert.equal(meets(board, 0, -3.3, 'top'), true)
    assert.equal(meets(board, 0, 1.2, 'top'), false)
    assert.equal(meets(board, 3.3, 0, 'top'), false)
})

test('holes of CircuitJSON boards lie beside the middle of their pad', () => {
    // The board counts y up and the drawing down, so 4.5 is drawn at -4.5.
    assert.match(
        drawn(readCircuitJsonBoard(), 'pcb-via__hole', 'top'),
        / cx="3\.5" cy="-4\.5" r="0\.4"/
    )
})
