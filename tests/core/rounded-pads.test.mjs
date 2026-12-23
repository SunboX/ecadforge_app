import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MIL = 0.0254

/**
 * Opens an invented KiCad board with one part at 60, 60 and one pad with round
 * corners in its middle.
 * @param {{ size: number[], ratio: number, side?: 'F' | 'B' }} options Size of the pad in millimeters, share of its round corners, and side of the part.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function open({ size, ratio, side = 'F' }) {
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            `(footprint "Made:Round" (layer "${side}.Cu") (at 60 60)
                (property "Reference" "U1" (at 0 -9) (layer "${side}.SilkS"))
                (pad "1" smd roundrect (at 0 0) (size ${size.join(' ')})
                    (layers "${side}.Cu" "${side}.Mask" "${side}.Paste")
                    (roundrect_rratio ${ratio})))`
        ])
    })
}

test('the board view shows and selects round corners as KiCad fills them', async () => {
    for (const { size, ratio, radius } of [
        { size: [2.4, 1.4], ratio: 0.25, radius: 0.35 },
        { size: [1.4, 2.4], ratio: 0.25, radius: 0.35 },
        { size: [2.4, 1.4], ratio: 0.5, radius: 0.7 }
    ]) {
        for (const [side, shown] of [
            ['F', 'top'],
            ['B', 'bottom']
        ]) {
            const message = `${size} ${ratio} ${side}`
            const [{ documentModel }] = await open({ size, ratio, side })
            // The middle of the curve lies this far inside of the corner.
            const inset = radius * (1 - Math.SQRT1_2)
            const meets = (distance) =>
                EcadRendererService.hitTestPcb(
                    documentModel,
                    {
                        x: 60 + size[0] / 2 - distance,
                        y: 60 + size[1] / 2 - distance
                    },
                    { side: shown }
                ).some(({ type }) => type === 'pad')

            assert.match(
                String(PcbViewRenderer.render(documentModel, shown)),
                new RegExp(
                    ` width="${size[0]}" height="${size[1]}" rx="${radius}" ry="${radius}"`,
                    'u'
                ),
                message
            )
            assert.equal(meets(inset - 0.01), false, message)
            assert.equal(meets(inset + 0.01), true, message)
        }
    }
})

test('the 3D view and KiCad footprints keep rectangles with round corners', async () => {
    const documents = await open({ size: [2.4, 1.4], ratio: 0.25 })
    const [shown] = EcadScene3dService.build(documents[0].documentModel).detail
        .pads
    const result = await FakePartDocuments.export('kicad', documents)
    const path = result.paths.find((name) => name.endsWith('.kicad_mod'))
    const footprint = new TextDecoder().decode(result.bytes(path))

    assert.equal(shown.outlineRegions, undefined)
    assert.ok(Math.abs(shown.sizeTopX * MIL - 2.4) < 0.001)
    assert.ok(Math.abs(shown.sizeTopY * MIL - 1.4) < 0.001)
    assert.match(footprint, /\(pad "1" smd roundrect/u)
    assert.match(footprint, /\(roundrect_rratio 0\.25\)/u)
})
