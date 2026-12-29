import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakeNetDesign } from '../helpers/FakeNetDesign.mjs'
import { FakeProjectSession } from '../helpers/FakeProjectSession.mjs'

/** Parts of two designs. Only their references are the same. */
const FIRST = [
    { reference: 'R1', value: '10k', footprint: 'R0402' },
    { reference: 'R2', value: '4k7', footprint: 'R0402' },
    { reference: 'C1', value: '100n', footprint: 'C0402' }
]
const SECOND = [
    { reference: 'R1', value: '330', footprint: 'R0805' },
    { reference: 'R2', value: '1M', footprint: 'R0805' },
    { reference: 'C1', value: '22p', footprint: 'C0805' }
]
const [FIRST_VALUES, SECOND_VALUES] = [FIRST, SECOND].map((parts) =>
    Object.fromEntries(parts.map(({ reference, value }) => [reference, value]))
)
const NO_VALUES = { R1: '', R2: '', C1: '' }

/**
 * Leaves out the values of a design.
 * @param {object[]} parts Parts of the design.
 * @returns {object[]}
 */
const bare = (parts) => parts.map((part) => ({ ...part, value: '' }))

/**
 * Opens files step by step and reads the values that the sidebar shows.
 * @param {string} name End of the path of the board.
 * @param {...{ [path: string]: string }} steps Contents by their path.
 * @returns {Promise<{ [reference: string]: string }>}
 */
async function valuesOf(name, ...steps) {
    const session = await FakeProjectSession.start()
    for (const files of steps) await session.open(files)

    const { snapshot } = session
    const { id, documentModel } = snapshot.documents.find((entry) =>
        EcadDocumentType.fileName(entry.documentModel).endsWith(name)
    )
    const html = ViewerSidebarRenderer.render(
        {
            ...snapshot,
            activeDocumentId: id,
            documentModel,
            activeSidebarTab: 'components'
        },
        (key) => key
    )
    return Object.fromEntries(
        html
            .split('data-pcb-component-key="')
            .slice(1)
            .map((row) => [
                row.slice(0, row.indexOf('"')),
                /component-value">([^<]*)/u.exec(row)?.[1] || ''
            ])
    )
}

test('a board shows its own values beside another board', async () => {
    const first = { 'first.kicad_pcb': FakeDesign.board(FIRST) }
    const second = { 'second.kicad_pcb': FakeDesign.board(SECOND) }

    for (const steps of [
        [first, second],
        [second, first],
        [{ ...first, ...second }]
    ]) {
        assert.deepEqual(
            await valuesOf('first.kicad_pcb', ...steps),
            FIRST_VALUES
        )
        assert.deepEqual(
            await valuesOf('second.kicad_pcb', ...steps),
            SECOND_VALUES
        )
    }
})

test('the sheet of another design states no values of a board', async () => {
    const sheet = { 'other.kicad_sch': FakeDesign.sheet(SECOND) }
    for (const [parts, values] of [
        [FIRST, FIRST_VALUES],
        [bare(FIRST), NO_VALUES]
    ]) {
        const board = {
            'board.kicad_pcb': FakeDesign.board(
                // The other design has pins that this board has no pads for.
                parts.map((part) => ({ ...part, pads: ['A', 'K'] }))
            )
        }
        assert.deepEqual(
            await valuesOf('board.kicad_pcb', sheet, board),
            values
        )
    }

    // Its own board does not bring the sheet any nearer.
    const project = {
        ...sheet,
        'other.kicad_pcb': FakeDesign.board(SECOND)
    }
    assert.deepEqual(
        await valuesOf('board.kicad_pcb', project, {
            'board.kicad_pcb': FakeDesign.board(bare(FIRST))
        }),
        NO_VALUES
    )
})

test('a sheet that was opened on its own states the values of its board', async () => {
    const board = { 'board.kicad_pcb': FakeDesign.board(bare(FIRST)) }
    const sheet = { 'sheet.kicad_sch': FakeDesign.sheet(FIRST) }

    assert.deepEqual(await valuesOf('board.kicad_pcb', board), NO_VALUES)
    for (const steps of [
        [sheet, board],
        [board, sheet]
    ]) {
        assert.deepEqual(
            await valuesOf('board.kicad_pcb', ...steps),
            FIRST_VALUES
        )
    }
})

test('projects that were opened in one step keep their values', async () => {
    const files = {}
    for (const [folder, parts] of [
        ['first', FIRST],
        ['second', SECOND]
    ]) {
        files[`made/${folder}/board.kicad_pcb`] = FakeDesign.board(bare(parts))
        files[`made/${folder}/sheet.kicad_sch`] = FakeDesign.sheet(parts)
    }

    assert.deepEqual(
        await valuesOf('first/board.kicad_pcb', files),
        FIRST_VALUES
    )
    assert.deepEqual(
        await valuesOf('second/board.kicad_pcb', files),
        SECOND_VALUES
    )
})

test('sheets that the design shows no more state no values of its parts', async () => {
    const rootId = '00000000-0000-4000-8000-00000000a001'
    const ids = [1, 2, 3].map(
        (number) => '00000000-0000-4000-8000-00000000b00' + number
    )
    const place = `/${rootId}/${FakeNetDesign.symbolId(0)}`
    const gone = `/${rootId}/00000000-0000-4000-8000-00000000dead`
    const placed = (parts, path) =>
        parts.map((part) => ({
            ...part,
            uses: [['made', part.reference, path]]
        }))
    const [first, second, third] = FIRST.map((part, index) => ({
        ...part,
        id: ids[index]
    }))
    const files = {
        // The first part is another one here, the second an older version.
        'made/before.kicad_sch': FakeDesign.sheet(
            placed(
                [
                    { ...first, value: '11k', id: ids[2] },
                    { ...second, value: '5k1' },
                    third
                ],
                gone
            )
        ),
        'made/main.kicad_sch': FakeNetDesign.withId(
            FakeNetDesign.sheet(
                [],
                [],
                [
                    {
                        place: 1,
                        name: 'part',
                        file: 'used.kicad_sch',
                        entries: {}
                    }
                ]
            ),
            rootId
        ),
        'made/used.kicad_sch': FakeDesign.sheet(placed([second], place))
    }

    assert.deepEqual(
        await valuesOf('main.kicad_pcb', {
            ...files,
            'made/main.kicad_pcb': FakeDesign.board(
                bare([first, second, third])
            )
        }),
        { R1: '', R2: '4k7', C1: '100n' }
    )
    assert.deepEqual(
        await valuesOf('main.kicad_pcb', {
            ...files,
            'made/main.kicad_pcb': FakeDesign.board([
                { ...first, value: '12k' },
                second,
                { ...third, value: '220n' }
            ])
        }),
        { R1: '12k', R2: '4k7', C1: '220n' }
    )
})

test('two versions of a design in one folder keep their values', async () => {
    // Copies of a design have the same symbols, so only the names of the
    // files tell which sheet belongs to which board.
    const ids = [1, 2, 3].map(
        (number) => '00000000-0000-4000-8000-00000000b00' + number
    )
    const version = (parts) =>
        parts.map((part, index) => ({ ...part, id: ids[index] }))
    const first = version(FIRST)
    const [second, ...rest] = version(FIRST).map((part) => ({
        ...part,
        value: part.value + '9'
    }))
    const files = (name, sheet, board) => ({
        [`made/${name}.kicad_sch`]: FakeDesign.sheet(sheet),
        [`made/${name}.kicad_pcb`]: FakeDesign.board(board)
    })
    const values = { R1: '10k9', R2: '4k79', C1: '100n9' }
    const old = files('one', first, first)
    const now = files('two', [second, ...rest], [second, ...rest])

    for (const steps of [
        [{ ...old, ...now }],
        [{ ...now, ...old }],
        [old, now],
        [now, old]
    ]) {
        assert.deepEqual(
            await valuesOf('one.kicad_pcb', ...steps),
            FIRST_VALUES
        )
        assert.deepEqual(await valuesOf('two.kicad_pcb', ...steps), values)
    }

    // A value that is missing does not come from the other version either.
    assert.deepEqual(
        await valuesOf('two.kicad_pcb', {
            ...old,
            ...files(
                'two',
                [{ ...second, value: '' }, ...rest],
                [{ ...second, value: '' }, ...rest]
            )
        }),
        { ...values, R1: '' }
    )
})

test('the sheets of a design state values wherever they lie in its folders', async () => {
    const [first, second, third] = FIRST
    assert.deepEqual(
        await valuesOf('main.kicad_pcb', {
            'made/parts/deep.kicad_sch': FakeDesign.sheet([third]),
            'made/next.kicad_sch': FakeDesign.sheet([second]),
            'made/main.kicad_sch': FakeDesign.sheet([first]),
            'made/main.kicad_pcb': FakeDesign.board(bare(FIRST))
        }),
        FIRST_VALUES
    )
})
