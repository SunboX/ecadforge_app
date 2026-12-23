import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MIL = 0.0254

/**
 * Opens an invented KiCad board with one part at 60, 60. Its pads are 2.4 x 1.4 mm.
 * @param {{ side?: 'F' | 'B', turn?: number, pads: string[] }} options Side and angle of the part, and the pads.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function open({ side = 'F', turn = 0, pads }) {
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            `(footprint "Made:Trapezoid" (layer "${side}.Cu") (at 60 60 ${turn})
                (property "Reference" "U1" (at 0 -9) (layer "${side}.SilkS"))
                ${pads.join(' ')})`
        ])
    })
}

/**
 * Writes a surface pad of 2.4 x 1.4 mm.
 * @param {{ number?: string, at?: string, shape?: string, side?: 'F' | 'B' }} options Number, place with the angle on the board, form, and side.
 * @returns {string}
 */
function pad({ number = '1', at = '0 0', shape = 'trapezoid', side = 'F' }) {
    const delta = shape === 'trapezoid' ? '(rect_delta 0 0.4)' : ''
    return `(pad "${number}" smd ${shape} (at ${at}) (size 2.4 1.4) ${delta}
        (layers "${side}.Cu" "${side}.Mask" "${side}.Paste"))`
}

/**
 * Checks a size that was rounded on its way.
 * @param {number} actual Size in mil.
 * @param {number} expected Size in millimeters.
 * @returns {void}
 */
function assertSize(actual, expected) {
    assert.ok(Math.abs(actual * MIL - expected) < 0.001, `${actual * MIL}`)
}

test('the board view shows and selects trapezoids as KiCad fills them', async () => {
    for (const [side, shown] of [
        ['F', 'top'],
        ['B', 'bottom']
    ]) {
        const [{ documentModel }] = await open({ side, pads: [pad({ side })] })
        const meets = (x, y) =>
            EcadRendererService.hitTestPcb(
                documentModel,
                { x: 60 + x, y: 60 + y },
                { side: shown }
            ).some(({ type }) => type === 'pad')

        // The lower side is 2.8 mm wide and the upper one 2 mm.
        assert.match(
            String(PcbViewRenderer.render(documentModel, shown)),
            / d="M 59 59\.3 L 61 59\.3 L 61\.4 60\.7 L 58\.6 60\.7 Z"/
        )
        assert.equal(meets(1.3, 0.6), true, side)
        assert.equal(meets(-1.3, 0.6), true, side)
        assert.equal(meets(1.15, -0.6), false, side)
        assert.equal(meets(-1.15, -0.6), false, side)
    }
})

test('the 3D view gets the outline of trapezoids', async () => {
    const [{ documentModel }] = await open({ pads: [pad({})] })
    const [shown] = EcadScene3dService.build(documentModel).detail.pads

    assert.equal(shown.outlineRegions.length, 1)
    assertSize(shown.sizeTopX, 2.8)
    assertSize(shown.sizeTopY, 1.4)
})
