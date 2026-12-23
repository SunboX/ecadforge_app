import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeSharedReferenceBoards } from '../helpers/FakeSharedReferenceBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const TABS = ['info', 'layers', 'components', 'nets', 'project', 'model3d']
const FILES = {
    'made/board.kicad_pcb': FakeViewerPage.BOARD,
    'made/sheet.kicad_sch': FakePartDocuments.sheet(
        [
            { reference: 'R1', symbol: '4k7', place: '(at 50.8 63.5 0)' },
            { reference: 'R2', symbol: '4k7', place: '(at 101.6 63.5 0)' }
        ],
        [FakePartDocuments.symbol({ name: '4k7' })]
    )
}

/**
 * Renders the sidebar for one state.
 * @param {{ id: string, documentModel: object }[]} documents Opened documents.
 * @param {object} state Fields of the app state.
 * @param {(key: string) => string} [translate] Translation lookup.
 * @returns {string}
 */
const renderSidebar = (documents, state, translate = (key) => key) => {
    const snapshot = {
        activeDocumentId: documents[0].id,
        selectedPcbComponents: {},
        selectedNets: {},
        hiddenPcbLayers: {},
        documents,
        ...state
    }
    snapshot.documentModel = documents.find(
        ({ id }) => id === snapshot.activeDocumentId
    ).documentModel
    return ViewerSidebarRenderer.render(snapshot, translate)
}

test('The sidebar shows opened documents like those that may change', async () => {
    const opened = await FakeViewerPage.open(FILES)
    const [board, sheet] = opened.map(({ id }) => id)
    assert.ok(opened.every((entry) => Object.isFrozen(entry.documentModel)))
    const states = TABS.flatMap((activeSidebarTab) => [
        { activeSidebarTab },
        {
            activeSidebarTab,
            selectedPcbComponents: { [board]: 'R1', [sheet]: 'R2' },
            selectedNets: { [board]: 'N$1' }
        },
        {
            activeSidebarTab,
            selectedNets: { [board]: 'GND' },
            pcbInteractionPreview: {
                documentId: board,
                componentKey: 'R2',
                netName: 'N$1'
            }
        },
        { activeSidebarTab, activeDocumentId: sheet }
    ])

    for (const state of [...states, ...states.toReversed()]) {
        assert.equal(
            renderSidebar(opened, state),
            // Copies are not frozen, so nothing of them is kept.
            renderSidebar(structuredClone(opened), state),
            JSON.stringify(state)
        )
    }
})

test('The kept rows of the sidebar follow language and open documents', async () => {
    const [board, sheet] = await FakeViewerPage.open(FILES)
    const state = { activeSidebarTab: 'components' }
    const alone = renderSidebar([board], state)

    assert.doesNotMatch(alone, /4k7/)
    // The sheet beside the board knows the values of its parts.
    const beside = renderSidebar([board, sheet], state)
    assert.match(beside, /4k7/)
    assert.equal(renderSidebar([board], state), alone)
    assert.equal(renderSidebar([board, sheet], state), beside)

    for (const activeSidebarTab of ['components', 'nets', 'info']) {
        const translate = (key) => 'other ' + key
        const tab = { activeSidebarTab }
        renderSidebar([board], tab)
        assert.equal(
            renderSidebar([board], tab, translate),
            renderSidebar(structuredClone([board]), tab, translate)
        )
    }
})

test('The sidebar notices changes of documents that are not frozen', () => {
    const documentModel = FakeSharedReferenceBoards.altium()
    documentModel.pcb.nets = [{ name: 'FIRST' }]
    const board = { id: 'board', documentModel }
    const show = (activeSidebarTab) =>
        renderSidebar([board], { activeSidebarTab })
    assert.match(show('components'), />R10</)
    assert.match(show('nets'), />FIRST</)

    documentModel.pcb.components.at(-1).designator = 'R77'
    documentModel.pcb.nets.push({ name: 'SECOND' })

    assert.doesNotMatch(show('components'), />R10</)
    assert.match(show('components'), />R77</)
    assert.match(show('nets'), />SECOND</)
})
