import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'

const COPPER = 'made/board-F_Cu.gtl'
const PLATED = ';TYPE=PLATED'
const NON_PLATED = ';TYPE=NON_PLATED'

/**
 * Writes a drill file with one hole for every tool.
 * @param {string[]} platings Statement before each tool.
 * @returns {string}
 */
const drillFile = (...platings) =>
    [
        'M48',
        'METRIC',
        ...platings.flatMap((plating, index) => [
            plating,
            `T${index + 1}C0.800`
        ]),
        '%',
        'G90',
        ...platings.flatMap((_plating, index) => [
            `T${index + 1}`,
            `X${5 + index}.0Y5.0`
        ]),
        'M30',
        ''
    ].join('\n')

/**
 * Opens a package and returns the names of its drill files in the layer list.
 * @param {{ [name: string]: string }} files Drill files by name.
 * @returns {Promise<string[]>}
 */
async function namesOf(files) {
    const app = await FakeGerberApp.open({
        board: {
            [COPPER]: FakeGerberPackage.FILES[COPPER],
            ...Object.fromEntries(
                Object.entries(files).map(([name, content]) => [
                    `made/${name}`,
                    content
                ])
            )
        }
    })
    const [copper, ...names] = app.layerNames
    assert.equal(copper, 'Top Layer')
    return names
}

test('The layer list tells the drill files of a package apart', async () => {
    const app = await FakeGerberApp.open()
    assert.deepEqual(app.layerNames.slice(-3), [
        'Outline',
        'Drl PTH',
        'Drl NPTH'
    ])

    for (const [files, names] of [
        // A single file needs no further word.
        [{ 'board.drl': drillFile(PLATED) }, ['Drl']],
        [{ 'board.drl': drillFile(PLATED, NON_PLATED) }, ['Drl']],
        [
            {
                'board-1.drl': drillFile(NON_PLATED),
                'board-2.drl': drillFile(PLATED)
            },
            ['Drl NPTH', 'Drl PTH']
        ],
        // The holes decide, unless a file has none.
        [
            {
                'board-NPTH.drl': drillFile(),
                'board-PTH.drl': drillFile(PLATED)
            },
            ['Drl NPTH', 'Drl PTH']
        ],
        [
            {
                'board-1.drl': drillFile(PLATED, NON_PLATED),
                'board-2.drl': drillFile(PLATED)
            },
            ['Drl', 'Drl PTH']
        ],
        // Files with equal holes, such as those of blind vias.
        [
            {
                'board-1-2.drl': drillFile(PLATED),
                'board-2-4.drl': drillFile(PLATED),
                'board-NPTH.drl': drillFile(NON_PLATED)
            },
            ['board-1-2.drl', 'board-2-4.drl', 'Drl NPTH']
        ],
        [
            {
                'board-RoundHoles.txt': drillFile(PLATED),
                'board-SlotHoles.txt': drillFile(PLATED)
            },
            ['Drl', 'Slot']
        ]
    ]) {
        assert.deepEqual(await namesOf(files), names)
    }
})
