import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbScene3dBuilder } from 'altium-toolkit/extensions'
import { PcbScene3dCopperTextFactory } from 'pcb-scene3d-viewer/scene3d'

/** Finds the center of the round-capped stroke of one straight glyph. */
function strokeCenter(polygon) {
    const xs = polygon.map((point) => point.x)
    const ys = polygon.map((point) => point.y)
    return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2
    }
}

test('rotated underside lettering keeps two mirrored rows along their authored baseline', () => {
    const angle = (24 * Math.PI) / 180
    const rowPitch = 31
    const anchors = [
        { x: 180, y: 93 },
        {
            x: 180 - rowPitch * Math.sin(angle),
            y: 93 + rowPitch * Math.cos(angle)
        }
    ]
    const scene = PcbScene3dBuilder.build({
        pcb: {
            boardOutline: { minX: 0, minY: 0, widthMil: 300, heightMil: 200 },
            primitiveLayers: [{ layerId: 34, name: 'Bottom Overlay' }],
            texts: anchors.map((anchor) => ({
                ...anchor,
                layerId: 34,
                mirrored: true,
                rotation: 24,
                height: 12,
                strokeWidth: 2,
                fontType: 0,
                isFrame: false,
                textboxRectWidth: 54,
                textBorderMil: 0,
                text: 'II'
            }))
        }
    })
    const rows = scene.detail.silkscreen.bottom.texts.map((text) =>
        PcbScene3dCopperTextFactory.strokeCutouts(text).map(strokeCenter)
    )
    assert.equal(rows.length, 2)
    for (const [first, second] of rows) {
        const dx = second.x - first.x
        const dy = second.y - first.y
        // Mirrored text advances towards decreasing X along this board edge.
        assert.ok(dx < 0)
        // The two single-stroke glyphs span the centerlines in the native box.
        assert.ok(Math.abs(Math.hypot(dx, dy) - 50) < 1e-6)
        assert.ok(Math.abs(dy / dx - Math.tan(angle)) < 1e-6)
    }
    assert.ok(
        Math.abs(rows[1][0].x - rows[0][0].x + rowPitch * Math.sin(angle)) <
            1e-6
    )
    assert.ok(
        Math.abs(rows[1][0].y - rows[0][0].y - rowPitch * Math.cos(angle)) <
            1e-6
    )
})
