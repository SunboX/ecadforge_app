import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

test('the PCB drawing keeps off-board silk after preparing a 3D view', async () => {
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': `(kicad_pcb (version 20240108) (generator pcbnew)
            (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
            (gr_rect (start 40 30) (end 60 40) (stroke (width 0.1) (type solid)) (fill none) (layer "Edge.Cuts"))
            (gr_text "Q23" (at 50 25) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
            (gr_line (start 38 32) (end 45 32) (stroke (width 0.25) (type solid)) (layer "F.SilkS")))`
    })
    const scene = await EcadScene3dService.prepare(documents[0].documentModel)
    assert.ok(Math.abs(scene.board.widthMil * 0.0254 - 20) < 1e-5)
    assert.ok(Math.abs(scene.board.heightMil * 0.0254 - 10) < 1e-5)
    assert.equal(scene.detail.silkscreen.top.texts.length, 1)
    assert.equal(scene.detail.silkscreen.top.tracks.length, 1)

    const { drawing } = new FakeBoardApp(documents)
    const [label] = drawing.querySelectorAll('.pcb-label')
    assert.equal(label.getAttribute('aria-label'), 'Q23')
    assert.equal(label.getAttribute('transform'), 'rotate(0 50 25)')
    const [line] = drawing.querySelectorAll('.pcb-drawing--silk')
    assert.equal(Number(line.getAttribute('x1')), 38)
    assert.equal(Number(line.getAttribute('x2')), 45)
})
