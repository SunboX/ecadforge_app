import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'

/**
 * Reads an invented KiCad board with one part at 120, 100. Its only pad has an
 * anchor of 0.4 mm and shapes of its own.
 * @param {string} shapes Shapes of the pad.
 * @param {{ side?: 'F' | 'B', rotation?: number }} [place] Side and angle of the part.
 * @returns {object}
 */
function readBoard(shapes, { side = 'F', rotation = 0 } = {}) {
    const text = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "NET_A")
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (footprint "MADE" (layer "${side}.Cu") (at 120 100 ${rotation})
  (property "Reference" "U3" (at 0 -9) (layer "${side}.SilkS"))
  (pad "1" smd custom (at 0 0 ${rotation}) (size 0.4 0.4) (layers "${side}.Cu") (net 1 "NET_A")
   (options (clearance outline) (anchor circle)) (primitives ${shapes}))))`

    return EcadParserService.parseArrayBuffer(
        'made/board.kicad_pcb',
        new TextEncoder().encode(text).buffer
    )
}

/**
 * Tells which part a click selects.
 * @param {object} board Loaded board.
 * @param {number} x Place from the part in the file, to the right.
 * @param {number} y Place from the part in the file, downwards.
 * @param {'top' | 'bottom'} side Shown side.
 * @returns {string | undefined}
 */
function clickedPart(board, x, y, side) {
    return EcadRendererService.hitTestPcb(
        board,
        { x: 120 + x, y: 100 + y },
        { side }
    ).find(({ componentKey }) => componentKey)?.componentKey
}

const AREA =
    '(gr_poly (pts (xy -1 -1.5) (xy 5 -1.5) (xy 5 2) (xy -1 2)) (width 0) (fill yes))'

test('clicks on the whole form of a KiCad pad select its part', () => {
    const board = readBoard(AREA)

    for (const [x, y] of [
        [0, 0],
        [1.1, -0.1],
        [4.8, 1.8],
        [-0.8, -1.3]
    ]) {
        assert.equal(clickedPart(board, x, y, 'top'), 'U3', `${x}, ${y}`)
    }
    assert.equal(clickedPart(board, 7, 0, 'top'), undefined)
    assert.equal(clickedPart(board, 1, 4, 'top'), undefined)
})

test('clicks follow the form of a KiCad pad on turned and bottom parts', () => {
    // A quarter turn counter-clockwise leads from right to up.
    const turned = readBoard(AREA, { rotation: 90 })
    assert.equal(clickedPart(turned, 0, -4.5, 'top'), 'U3')
    assert.equal(clickedPart(turned, 4.5, 0, 'top'), undefined)

    const bottom = readBoard(AREA, { side: 'B' })
    assert.equal(clickedPart(bottom, 4.5, 0, 'bottom'), 'U3')
    assert.equal(clickedPart(bottom, -4.5, 0, 'bottom'), undefined)
})

test('lines of KiCad pads are drawn and clicked in the width of the file', () => {
    for (const width of ['(width 2)', '(stroke (width 2) (type solid))']) {
        const board = readBoard(`(gr_line (start 0 0) (end 4 0) ${width})`)
        const line = String(PcbViewRenderer.render(board, 'top')).match(
            /<line class="pcb-pad-primitive [^>]*>/
        )?.[0]

        assert.match(line || '', / stroke-width="2"/, width)
        assert.equal(clickedPart(board, 4, 0.9, 'top'), 'U3', width)
        assert.equal(clickedPart(board, 4, 2, 'top'), undefined, width)
    }
})
