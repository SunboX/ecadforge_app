import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'

// More corners than one function call may take arguments, and with all zones
// together more values than the shared toolkit took before.
const CORNERS = 200_000
const ZONES = 5

/**
 * Writes a made-up board with round filled zones beside each other.
 * @returns {ArrayBuffer}
 */
function largeBoard() {
    const zones = Array.from({ length: ZONES }, (_, zone) => {
        const points = Array.from({ length: CORNERS }, (_, index) => {
            const angle = (index * 2 * Math.PI) / CORNERS
            const x = 10 + zone * 20 + 8 * Math.cos(angle)
            return `(xy ${x.toFixed(6)} ${(10 + 8 * Math.sin(angle)).toFixed(6)})`
        })
        return `(zone (net ${zone + 1}) (net_name "PLANE${zone}") (layer "F.Cu")
            (hatch edge 0.5) (connect_pads (clearance 0.2)) (min_thickness 0.2)
            (fill yes (thermal_gap 0.3) (thermal_bridge_width 0.3))
            (polygon (pts (xy ${zone * 20 + 1} 1) (xy ${zone * 20 + 19} 1) (xy ${zone * 20 + 19} 19) (xy ${zone * 20 + 1} 19)))
            (filled_polygon (layer "F.Cu") (pts ${points.join(' ')})))`
    })
    return new TextEncoder().encode(`(kicad_pcb (version 20240108)
        (generator "made") (general (thickness 1.6))
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
        (net 0 "") ${zones.map((_, zone) => `(net ${zone + 1} "PLANE${zone}")`).join(' ')}
        (gr_rect (start 0 0) (end ${ZONES * 20} 20)
            (stroke (width 0.1) (type solid)) (fill none) (layer "Edge.Cuts"))
        ${zones.join('\n')})`).buffer
}

test('KiCad boards with very large zones open, draw, and take clicks', () => {
    const documentModel = EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        largeBoard()
    )
    const markup = EcadRendererService.renderPcb(documentModel, { side: 'top' })
    assert.equal(markup.match(/class="pcb-zone"/gu)?.length, ZONES)
    const netAt = (x, y) =>
        EcadRendererService.hitTestPcb(documentModel, { x, y }, { side: 'top' })
            .map((hit) => hit.netName)
            .filter(Boolean)
    for (let zone = 0; zone < ZONES; zone += 1) {
        assert.deepEqual(netAt(10 + zone * 20, 10), [`PLANE${zone}`])
        assert.deepEqual(netAt(20 + zone * 20, 10), [])
    }
    assert.ok(EcadScene3dService.build(documentModel))
})
