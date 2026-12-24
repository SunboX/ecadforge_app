import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadGerberFabrication } from '../../src/core/ecad/EcadGerberFabrication.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MIL_PER_MM = 1 / 0.0254

/**
 * Opens the round board like the app.
 * @param {'Excellon' | 'Gerber'} [drillFormat] Format of its drill files.
 * @returns {Promise<object>} Opened document.
 */
const openRound = async (drillFormat) => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.round(drillFormat)
    )
    return documentModel
}

/**
 * Reads the holes of the opened files.
 * @param {object} documentModel Opened document.
 * @returns {object[]} Holes without the numbers of their tools.
 */
const holes = (documentModel) =>
    EcadGerberFabrication.layers(documentModel).flatMap(({ drills }) =>
        drills.map(({ tool, ...hole }) => hole)
    )

test('Gerber drill files give the same holes as Excellon files', async () => {
    const [excellon, gerber] = await Promise.all(
        ['Excellon', 'Gerber'].map(openRound)
    )

    assert.deepEqual(holes(gerber), [
        { x: 10, y: 15, diameter: 0.8, plated: true },
        { x: 30, y: 15, diameter: 0.8, plated: true },
        {
            type: 'slot',
            x1: 18,
            y1: 7,
            x2: 22,
            y2: 7,
            diameter: 0.8,
            plated: true
        },
        { x: 20, y: 26, diameter: 3.2, plated: false }
    ])
    assert.deepEqual(holes(gerber), holes(excellon))

    // Only the names of the files may differ in the drawing.
    const elements = (documentModel) =>
        EcadRendererService.renderPcb(documentModel, { side: 'top' })
            .replaceAll('PTH-drl.gbr', 'PTH.drl')
            .replaceAll('pth-drl-gbr', 'pth-drl')
            .split('<')
    assert.deepEqual(elements(gerber), elements(excellon))
    assert.deepEqual(
        EcadScene3dService.build(gerber).detail,
        EcadScene3dService.build(excellon).detail
    )
})

test('A round Gerber board has a surface up to its edge', async () => {
    const documentModel = await openRound()
    const { board } = EcadScene3dService.build(documentModel)

    for (const size of [board.widthMil, board.heightMil]) {
        assert.ok(Math.abs(size - 30 * MIL_PER_MM) < 0.01)
    }
    for (const { x1, y1 } of board.segments) {
        const radius = Math.hypot(x1 - board.centerX, y1 - board.centerY)
        assert.ok(Math.abs(radius - 15 * MIL_PER_MM) < 0.01)
    }

    const markup = EcadRendererService.renderPcb(documentModel, { side: 'top' })
    const [, way] =
        /<path class="[^"]*pcb-board[^"]*" d="([^"]*)"/u.exec(markup) || []
    assert.ok(way, 'the surface is drawn')
    // One command cannot draw a whole circle.
    assert.ok(way.match(/A 15 15 /gu)?.length >= 2, way)
})
