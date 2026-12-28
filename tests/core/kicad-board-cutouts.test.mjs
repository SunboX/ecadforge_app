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

/**
 * Returns the corners of a rectangle.
 * @param {number} left Smallest X coordinate.
 * @param {number} top Smallest Y coordinate.
 * @param {number} right Largest X coordinate.
 * @param {number} bottom Largest Y coordinate.
 * @returns {[number, number][]}
 */
const rectangle = (left, top, right, bottom) => [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom]
]

/**
 * Tells how large the overview states a board.
 * @param {object} documentModel Opened document.
 * @returns {string}
 */
const statedSize = (documentModel) =>
    ViewerSidebarOverviewRenderer.render(documentModel, (key) => key).match(
        />([\d.]+ x [\d.]+ mm)</u
    )[1]

test('a slot across two KiCad boards leaves the gap between them empty', async () => {
    const { app } = await openBoard(
        [
            [100, 80, 120, 100],
            [130, 80, 150, 100],
            [115, 88, 135, 92]
        ]
            .map((corners) => edge(rectangle(...corners)))
            .join('\n')
    )

    for (const side of ['top', 'bottom']) {
        app.turn(side)
        const places = [
            [110, 90],
            [117, 90],
            [125, 90],
            [125, 85],
            [133, 90],
            [140, 90]
        ].map(([x, y]) => app.showsBoard(x, y))
        assert.deepEqual(places, [true, false, false, false, false, true], side)
    }
})

test('slots of a part are no boards, with or without an edge around them', async () => {
    const part = `(footprint "Made:Socket" (layer "F.Cu") (at 160 90)
        (property "Reference" "J1" (at 0 0 0) (layer "F.SilkS"))
        ${edge(rectangle(-6, -1, -2, 1), 'fp_line')}
        ${edge(rectangle(2, -1, 6, 1), 'fp_line')}
        ${[
            [-9, -9],
            [9, 9]
        ]
            .map(
                ([x, y], index) =>
                    `(pad "${index + 1}" smd rect (at ${x} ${y}) (size 2 2) (layers "F.Cu"))`
            )
            .join('\n')})`

    const beside = await openBoard(
        `${edge(rectangle(100, 80, 130, 100))} ${part}`
    )
    assert.equal(beside.app.showsBoard(115, 90), true)
    assert.equal(beside.app.showsBoard(156, 90), false)
    assert.equal(statedSize(beside.documentModel), '30 x 20 mm')

    const alone = await openBoard(part)
    assert.deepEqual(
        [
            [160, 90],
            [165, 97],
            [156, 90],
            [164, 90]
        ].map(([x, y]) => alone.app.showsBoard(x, y)),
        [true, true, false, false]
    )
    assert.equal(statedSize(alone.documentModel), '20 x 20 mm')
})
