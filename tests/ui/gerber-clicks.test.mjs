import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'

/** Places with a track of the top, a track of the bottom, and a hole. */
const PLACES = [
    [12, 5],
    [14, 22],
    [36, 4]
]

/**
 * Clicks several places of the board.
 * @param {FakeGerberApp} app Operated app.
 * @param {number[][]} [places] Places in millimeters.
 * @returns {string[]} Names of the objects that the sidebar lists.
 */
const clicks = (app, places = PLACES) => places.map(([x, y]) => app.click(x, y))

test('Clicks go through hidden files of a Gerber package', async () => {
    const app = await FakeGerberApp.open()
    assert.deepEqual(clicks(app), ['Track', 'Track', 'Drill hole'])

    app.pressLayer('toggle', 'F_Cu')
    assert.deepEqual(clicks(app), ['', 'Track', 'Drill hole'])
    app.pressLayer('toggle', 'NPTH')
    assert.deepEqual(clicks(app), ['', 'Track', ''])
    app.turn('bottom')
    assert.deepEqual(clicks(app), ['', 'Track', ''])

    // A chosen file is drawn, even if it is hidden on the board.
    app.choose('F_Cu')
    assert.deepEqual(clicks(app), ['Track', '', ''])
    app.chooseBoard()
    assert.deepEqual(clicks(app), ['', 'Track', ''])

    app.pressPreset('all')
    assert.deepEqual(clicks(app), ['Track', 'Track', 'Drill hole'])
})

test('Clicks go through hidden objects of a Gerber package', async () => {
    const app = await FakeGerberApp.open()
    // Two pads and the end of a track lie around this hole.
    const places = [...PLACES, [10, 22]]

    for (const [hidden, expected] of [
        [[], ['Track', 'Track', 'Drill hole', 'Pad Track Pad Drill hole']],
        [['tracks'], ['', '', 'Drill hole', 'Pad Pad Drill hole']],
        [['pads'], ['Track', 'Track', 'Drill hole', 'Track Drill hole']],
        [
            ['holes', 'pads'],
            ['Track', 'Track', '', 'Track']
        ]
    ]) {
        app.set({ hiddenPcbObjects: { board: hidden } })
        assert.deepEqual(clicks(app, places), expected, hidden.join(' '))
    }
})

test('Clicks hit bends and slots of a Gerber package where they are drawn', async () => {
    for (const format of ['Excellon', 'Gerber']) {
        const app = await FakeGerberApp.open({
            board: FakeGerberPackage.round(format)
        })

        assert.deepEqual(
            clicks(app, [
                // On the bend, and halfway between its ends.
                [27.07, 22.07],
                [20, 15],
                // In the slot, at its round end, and beside it.
                [20, 7.3],
                [22.3, 7],
                [20, 7.7]
            ]),
            ['Track', '', 'Slot', 'Slot', ''],
            format
        )
    }
})

test('Clicks hit milled bends of a Gerber package where they are drawn', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.masked() })

    // The half circle runs from 20, 22 to 28, 22 and is 1.5 mm wide.
    for (const [x, y, isHit] of [
        [20, 22, true],
        [24, 18, true],
        [24, 18.7, true],
        [24, 17.3, true],
        [28, 22, true],
        [24, 22, false],
        [24, 19, false],
        [24, 26, false]
    ]) {
        assert.equal(app.click(x, y).startsWith('Slot'), isHit, `${x}, ${y}`)
    }
})

test('Clicks hit the holes that a drill file states in short', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.drilled() })

    assert.deepEqual(
        clicks(app, [
            // End of the row, of the slot, of the vias, and of the pattern.
            [16, 26],
            [25.3, 13],
            [8, 18],
            [18, 6],
            // Edge of the milled circle, and beside it.
            [35.4, 6],
            [36, 6],
            // Length of the row, moved zero point, and parking place.
            [2, 26],
            [20, 10],
            [39, 29]
        ]),
        [
            'Pad Pad Drill hole',
            'Pad Pad Slot',
            'Pad Pad Drill hole',
            'Pad Pad Drill hole',
            'Drill hole',
            '',
            '',
            '',
            ''
        ]
    )
})

test('Clicks closely beside a flat pad of a Gerber package find nothing', async () => {
    const app = await FakeGerberApp.open()

    // The oval pads of the bottom are twice as wide as high.
    assert.deepEqual(
        clicks(app, [
            [33, 14],
            [34.1, 14],
            [33, 14.9],
            [33, 13.1]
        ]),
        ['Pad', 'Pad', '', '']
    )
})

test('Clicks hit pads of a Gerber package only where they are drawn', async () => {
    const app = await FakeGerberApp.open({
        board: {
            ...FakeGerberPackage.FILES,
            // A bar of 6 by 1 mm, turned by 45 degrees, a ring, and a round
            // pad.
            'made/board-F_Cu.gtl': [
                '%FSLAX46Y46*%',
                '%MOMM*%',
                '%AMBAR*21,1,6,1,0,0,45*%',
                '%ADD10BAR*%',
                '%ADD11C,6X3*%',
                '%ADD12C,4*%',
                'D10*',
                'X12000000Y12000000D03*',
                'D11*',
                'X24000000Y12000000D03*',
                'D12*',
                'X24000000Y22000000D03*',
                'M02*'
            ].join('\n')
        }
    })

    for (const [x, y, expected] of [
        [13.8, 13.8, 'Pad'],
        [10.2, 10.2, 'Pad'],
        [13.8, 10.2, ''],
        [10.2, 13.8, ''],
        [26.2, 12, 'Pad'],
        [24, 12, ''],
        [24, 22, 'Pad'],
        [25.8, 23.8, '']
    ]) {
        assert.equal(app.click(x, y), expected, `${x}, ${y}`)
    }
})
