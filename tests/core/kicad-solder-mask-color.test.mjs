import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'

/**
 * Parses a rectangular board whose substrate and mask use different colors.
 * @param {string} color KiCad color of the mask.
 * @returns {object} Parsed board document.
 */
function boardWithMask(color) {
    const source = `(kicad_pcb (version 20240108) (generator pcbnew)
        (general (thickness 1.6))
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal)
            (39 "F.Mask" user) (38 "B.Mask" user) (44 "Edge.Cuts" user))
        (setup (stackup
            (layer "F.Mask" (type "Top Solder Mask") (color "${color}") (thickness 0.01))
            (layer "F.Cu" (type "copper") (thickness 0.035))
            (layer "dielectric 1" (type "core") (color "Yellow") (thickness 1.51))
            (layer "B.Cu" (type "copper") (thickness 0.035))
            (layer "B.Mask" (type "Bottom Solder Mask") (color "${color}") (thickness 0.01))))
        (gr_rect (start 0 0) (end 24 12) (stroke (width 0.05) (type default))
            (fill none) (layer "Edge.Cuts")))`
    return EcadParserService.parseArrayBuffer(
        'rectangle.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/** Both scene builders must deliver the authored color to each board mesh. */
test('KiCad solder mask RGB reaches the 3D board and its contours', async () => {
    for (const rgb of [0x000000, 0x254872]) {
        const document = boardWithMask('#' + rgb.toString(16).padStart(6, '0'))
        for (const scene of [
            EcadScene3dService.build(document),
            await EcadScene3dService.prepare(document)
        ]) {
            assert.equal(scene.board.surfaceColor, rgb)
            assert.ok(scene.board.contours.length > 0)
            for (const contour of scene.board.contours) {
                assert.equal(contour.surfaceColor, rgb)
            }
        }
    }
})

/** A named black mask stays dark even above a light substrate. */
test('a named black KiCad mask supplies a dark 3D surface', () => {
    const scene = EcadScene3dService.build(boardWithMask('Black'))
    const rgb = scene.board.surfaceColor
    assert.ok(Number.isInteger(rgb))
    for (const shift of [16, 8, 0]) {
        assert.ok(((rgb >> shift) & 255) < 80)
    }
})
