import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MIL = 0.0254

/** All corners of a pad. */
const ALL = 'top_left top_right bottom_left bottom_right'

/**
 * Opens an invented KiCad board with one part at 60, 60 and one pad of
 * 2.4 x 1.4 mm in its middle.
 * @param {{ side?: 'F' | 'B', turn?: number, round?: number, cut?: number, corners?: string }} options Side of the part, angle of the pad on the board, shares of the round and of the cut corners, and the cut corners.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function open(options) {
    const { side = 'F', turn = 0, round = 0.25, cut = 0.2 } = options
    const { corners = 'top_left' } = options
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            `(footprint "Made:Cut" (layer "${side}.Cu") (at 60 60 ${turn})
                (property "Reference" "U1" (at 0 -9) (layer "${side}.SilkS"))
                (pad "1" smd roundrect (at 0 0 ${turn}) (size 2.4 1.4)
                    (layers "${side}.Cu" "${side}.Mask" "${side}.Paste")
                    (roundrect_rratio ${round}) (chamfer_ratio ${cut})
                    (chamfer ${corners})))`
        ])
    })
}

/**
 * Returns the size of an area.
 * @param {{ x: number, y: number }[]} points Outline.
 * @returns {number}
 */
function areaOf(points) {
    const sum = points.reduce((total, point, index) => {
        const next = points[(index + 1) % points.length]
        return total + point.x * next.y - next.x * point.y
    }, 0)
    return Math.abs(sum) / 2
}

test('the board view shows and selects cut corners as KiCad fills them', async () => {
    for (const [side, shown] of [
        ['F', 'top'],
        ['B', 'bottom']
    ]) {
        const [{ documentModel }] = await open({ side, round: 0 })
        const meets = (x, y) =>
            EcadRendererService.hitTestPcb(
                documentModel,
                { x: 60 + x, y: 60 + y },
                { side: shown }
            ).some(({ type }) => type === 'pad')

        assert.match(
            String(PcbViewRenderer.render(documentModel, shown)),
            / d="M 59\.08 59\.3 L 61\.2 59\.3 L 61\.2 60\.7 L 58\.8 60\.7 L 58\.8 59\.58 Z"/
        )
        assert.equal(meets(-1.08, -0.58), false, side)
        assert.equal(meets(-1.04, -0.54), true, side)
        assert.equal(meets(1.18, -0.68), true, side)
    }
})

test('clicks and the 3D view follow the round corners beside a cut one', async () => {
    const [{ documentModel }] = await open({})
    const meets = (x, y) =>
        EcadRendererService.hitTestPcb(
            documentModel,
            { x: 60 + x, y: 60 + y },
            { side: 'top' }
        ).some(({ type }) => type === 'pad')
    const [shown] = EcadScene3dService.build(documentModel).detail.pads
    const [[ring]] = shown.outlineRegions
    const points = ring.map(([x, y]) => ({ x, y }))

    assert.equal(meets(1.12, 0.62), false)
    assert.equal(meets(1.08, 0.58), true)
    // `pcbnew` of KiCad 10 gives 3.24 square millimeters, a rectangle with
    // round corners would have 3.255.
    assert.ok(Math.abs(areaOf(points) * MIL * MIL - 3.24) < 0.004)
})
