import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerSidebarOverviewRenderer } from '../../src/ui/ViewerSidebarOverviewRenderer.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Writes the lines of a closed edge.
 * @param {[number, number][]} corners Corners in millimeters.
 * @param {string} kind Kind of the lines, `gr_line` or `fp_line`.
 * @returns {string}
 */
function edge(corners, kind = 'gr_line') {
    return corners
        .map(([x, y], index) => {
            const [endX, endY] = corners[(index + 1) % corners.length]
            return `(${kind} (start ${x} ${y}) (end ${endX} ${endY}) (stroke (width 0.05) (type solid)) (layer "Edge.Cuts"))`
        })
        .join('\n')
}

/**
 * Opens a KiCad board in the app.
 * @param {string} content Edge and parts of the board.
 * @returns {Promise<{ app: FakeBoardApp, documentModel: object }>}
 */
async function openBoard(content) {
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': `(kicad_pcb (version 20221018) (generator pcbnew)
         (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
         ${content})`
    })
    return {
        app: new FakeBoardApp(documents),
        documentModel: documents[0].documentModel
    }
}

test('the board view leaves the cutouts of a KiCad board empty on both sides', async () => {
    const { app } = await openBoard(`
        ${edge([
            [100, 80],
            [120, 80],
            [120, 90],
            [130, 90],
            [130, 120],
            [100, 120]
        ])}
        ${edge([
            [105, 95],
            [115, 95],
            [115, 99],
            [105, 99]
        ])}
        (footprint "Made:Slot" (layer "F.Cu") (at 120 110 90)
         ${edge(
             [
                 [-4, -1],
                 [4, -1],
                 [4, 1],
                 [-4, 1]
             ],
             'fp_line'
         )})`)

    for (const side of ['top', 'bottom']) {
        app.turn(side)
        const places = {
            board: app.showsBoard(110, 105),
            notch: app.showsBoard(125, 85),
            slot: app.showsBoard(110, 97),
            slotOfPart: app.showsBoard(120, 113),
            besideSlotOfPart: app.showsBoard(123, 110)
        }
        assert.deepEqual(
            places,
            {
                board: true,
                notch: false,
                slot: false,
                slotOfPart: false,
                besideSlotOfPart: true
            },
            side
        )
    }
})

test('the overview states a round KiCad board in its full size', async () => {
    // The arc runs from the lower to the upper end of the flat side on the
    // right, by way of the left. Its ends and middle alone are 48 mm high.
    const { documentModel } = await openBoard(`
        (gr_arc (start 118 124) (mid 70 100) (end 118 76) (stroke (width 0.05) (type solid)) (layer "Edge.Cuts"))
        (gr_line (start 118 76) (end 118 124) (stroke (width 0.05) (type solid)) (layer "Edge.Cuts"))`)
    const overview = ViewerSidebarOverviewRenderer.render(
        documentModel,
        (key) => key
    )

    assert.match(overview, />48 x 60 mm</u)
})
