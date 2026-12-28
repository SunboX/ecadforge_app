import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/** A quarter of a circle around 110 90 on the top and a three-quarter one around 135 90 on the bottom. */
const BOARD = `(kicad_pcb (version 20241229) (generator "pcbnew")
    (general (thickness 1.6))
    (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user))
    (net 0 "") (net 1 "BEND") (net 2 "BACK")
    (gr_rect (start 100 80) (end 150 100) (stroke (width 0.05) (type solid)) (fill none) (layer "Edge.Cuts"))
    (segment (start 118 90) (end 118 98) (width 0.6) (layer "F.Cu") (net 1))
    (arc (start 118 90) (mid 115.656854 84.343146) (end 110 82) (width 0.6) (layer "F.Cu") (net 1))
    (arc (start 141 90) (mid 130.757359 94.242641) (end 135 84) (width 0.6) (layer "B.Cu") (net 2)))`

/** Places on each side in millimeters, and the net of the track there. */
const PLACES = {
    top: [
        [[118, 94], 'BEND'],
        [[115.66, 84.34], 'BEND'],
        [[113.06, 82.61], 'BEND'],
        [[114, 86], null],
        [[109, 82], null],
        [[130.76, 94.24], null]
    ],
    bottom: [
        [[130.76, 94.24], 'BACK'],
        [[135, 96], 'BACK'],
        [[129, 90], 'BACK'],
        [[139.24, 85.76], null],
        [[115.66, 84.34], null]
    ]
}

/**
 * Opens the made-up board.
 * @returns {Promise<FakeBoardApp>}
 */
const openBoard = async () =>
    new FakeBoardApp(
        await FakeViewerPage.open({ 'made/board.kicad_pcb': BOARD })
    )

test('A click on the arc of a KiCad track lists the track and its net', async () => {
    const app = await openBoard()

    for (const [side, places] of Object.entries(PLACES)) {
        app.turn(side)
        for (const [[x, y], net] of places) {
            const where = `${side} ${x} ${y}`
            assert.deepEqual(app.click(x, y), net ? ['Track'] : [], where)
            if (net) assert.ok(app.listed[0].detail.includes(net), where)
        }
    }
})
