import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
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
