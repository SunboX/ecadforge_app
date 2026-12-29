import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Writes a KiCad 9 board of 20 x 20 mm with two pads that have teardrops.
 * @param {string} ratio Text of the filter ratio.
 * @returns {string}
 */
function board(ratio) {
    const pad = (number, x) => `(pad "${number}" smd rect (at ${x} 0) (size 2 2)
        (layers "F.Cu") (teardrops (best_length_ratio 0.5) (max_length 1)
        (best_width_ratio 1) (max_width 2) (curved_edges no)${ratio}
        (enabled yes) (allow_two_segments yes) (prefer_zone_connections yes)))`
    return `(kicad_pcb (version 20241229) (generator "pcbnew") (generator_version "9.0")
        (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user))
        (gr_rect (start 100 80) (end 120 100) (stroke (width 0.05) (type solid))
         (fill no) (layer "Edge.Cuts"))
        (footprint "Made:Pads" (layer "F.Cu") (at 110 90)
         (property "Reference" "J1" (at 0 -4) (layer "F.SilkS"))
         ${pad(1, -4)} ${pad(2, 4)}))`
}

test('boards open whose teardrops lack the parenthesis in front of a setting', async () => {
    // KiCad 9.0.0-rc2 and 9.0.0-rc3 wrote the first form, all others the second.
    for (const ratio of ['filter_ratio 0.9)', '(filter_ratio 0.9)']) {
        const app = new FakeBoardApp(
            await FakeViewerPage.open({ 'made/board.kicad_pcb': board(ratio) })
        )

        // On a pad the sidebar lists the pad together with its part.
        assert.deepEqual(
            [106, 110, 114].map((x) => app.click(x, 90).length),
            [2, 1, 2],
            ratio
        )
    }
})
