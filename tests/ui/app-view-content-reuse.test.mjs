import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewPcbContentReuseModel } from '../../src/ui/AppViewPcbContentReuseModel.mjs'
import { AppViewSchematicContentReuseModel } from '../../src/ui/AppViewSchematicContentReuseModel.mjs'

/**
 * Creates a content node that holds a rendered drawing.
 * @returns {{ querySelector: () => object }}
 */
function createContentNode() {
    return { querySelector: () => ({}) }
}

/**
 * Creates the state of one open document.
 * @param {string} activeView Active view.
 * @returns {object}
 */
function createSnapshot(activeView) {
    return {
        activeView,
        activeDocumentId: 'doc-1',
        documentModel: { fileName: 'open-document' },
        locale: 'en',
        parseStatus: 'ready'
    }
}

/**
 * Verifies loading another file does not rebuild the drawing on screen, which
 * would end a measurement and make screen readers read the drawing again.
 */
test('a mounted PCB is kept while another file loads or fails to load', () => {
    const contentNode = createContentNode()
    const controller = { side: 'top' }
    const snapshot = createSnapshot('pcb')
    AppViewPcbContentReuseModel.remember(contentNode, controller, snapshot)

    for (const parseStatus of ['loading', 'error', 'ready']) {
        assert.equal(
            AppViewPcbContentReuseModel.shouldReuse(contentNode, controller, {
                ...snapshot,
                parseStatus
            }),
            true,
            parseStatus
        )
    }
    assert.equal(
        AppViewPcbContentReuseModel.shouldReuse(contentNode, controller, {
            ...snapshot,
            documentModel: { fileName: 'other-document' }
        }),
        false
    )
})

test('a mounted schematic is kept while another file loads or fails to load', () => {
    const contentNode = createContentNode()
    const snapshot = createSnapshot('schematic')
    AppViewSchematicContentReuseModel.remember(contentNode, snapshot)

    for (const parseStatus of ['loading', 'error', 'ready']) {
        assert.equal(
            AppViewSchematicContentReuseModel.shouldReuse(contentNode, {
                ...snapshot,
                parseStatus
            }),
            true,
            parseStatus
        )
    }
    assert.equal(
        AppViewSchematicContentReuseModel.shouldReuse(contentNode, {
            ...snapshot,
            documentModel: { fileName: 'other-document' }
        }),
        false
    )
})
