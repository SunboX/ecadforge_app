import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerDeepLinkState } from '../../src/AppControllerDeepLinkState.mjs'
import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { NetSelectionModel } from '../../src/core/NetSelectionModel.mjs'
import { ViewDeepLinkState } from '../../src/ViewDeepLinkState.mjs'
import { FakeNetBoards } from '../helpers/FakeNetBoards.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { NAMES } = FakeNetBoards
const BOARD = 'document-0'
const SHEET = 'document-1'
const FILES = {
    'made/board.kicad_pcb': FakeNetBoards.board(),
    // Nets are numbered in the order of a file, so the reversed order gives the
    // same key to other nets.
    'made/sheet.kicad_sch': FakeNetBoards.sheet(
        NAMES.map((name) => name.replace(/^\//u, '')).reverse()
    )
}

/**
 * Opens the fake files as the state of the app.
 * @param {string} activeDocumentId Shown document.
 * @returns {Promise<{ state: AppState, keysOf: (documentId: string) => string[], nameOf: (documentId: string, key: string) => string }>}
 */
async function openState(activeDocumentId) {
    const documents = await FakePartDocuments.open(FILES)
    const modelOf = (documentId) =>
        documents.find(({ id }) => id === documentId).documentModel

    return {
        state: new AppState({ documents, activeDocumentId }),
        keysOf: (documentId) =>
            NetSelectionModel.resolveDocumentNetNames(modelOf(documentId)),
        nameOf: (documentId, key) =>
            key &&
            NetSelectionModel.resolveDeclaredNets(modelOf(documentId)).rawName(
                key
            )
    }
}

test('sheet and board select the same net, even where the keys differ', async () => {
    for (const [shown, other] of [
        [BOARD, SHEET],
        [SHEET, BOARD]
    ]) {
        const { state, keysOf, nameOf } = await openState(shown)
        const select = (netName) => {
            AppControllerPcbStateHandlers.handleNetSelection(state, {
                documentId: shown,
                netName
            })
            return state.getSnapshot().selectedNets
        }
        let swapped = 0

        assert.equal(keysOf(BOARD).length, NAMES.length)
        for (const key of keysOf(shown)) {
            const selected = select(key)
            assert.equal(selected[shown], key)
            assert.equal(
                nameOf(other, selected[other])?.replace(/^\//u, ''),
                nameOf(shown, key).replace(/^\//u, ''),
                `${shown} ${key}`
            )
            if (selected[other] !== key) swapped += 1

            assert.deepEqual(select(key), {}, `${shown} ${key}`)
        }
        assert.ok(swapped >= 4)
    }
})

test('an address opens the net that it was written for', async () => {
    const { state, keysOf } = await openState(BOARD)
    const environment = {
        location: { href: 'https://made.example/?demo=kicad' },
        history: {
            state: null,
            replaceState(_state, _title, href) {
                environment.location.href = href
            }
        }
    }

    for (const key of keysOf(BOARD)) {
        state.setValue('selectedNets', { [BOARD]: key })
        AppControllerDeepLinkState.sync(state.getSnapshot(), environment)
        state.setValue('selectedNets', {})
        AppControllerDeepLinkState.restoreNet(
            state,
            ViewDeepLinkState.resolveNet(environment.location.href)
        )
        assert.equal(state.getSnapshot().selectedNets[BOARD], key)
    }
})

test('an address may state the name of the document or of the file', async () => {
    const { state, keysOf, nameOf } = await openState(BOARD)
    const keys = keysOf(BOARD)
    const open = (name) => {
        const address = `https://made.example/?net=${encodeURIComponent(name)}`
        state.setValue('selectedNets', {})
        AppControllerDeepLinkState.restoreNet(
            state,
            ViewDeepLinkState.resolveNet(address)
        )
        return state.getSnapshot().selectedNets[BOARD]
    }

    for (const key of keys) {
        const name = nameOf(BOARD, key)
        assert.equal(open(key), key)
        // Shared links hold names of the document. So a name of the file that
        // is also one of these opens the net that the links mean.
        assert.equal(open(name), keys.includes(name) ? name : key, name)
    }
    assert.equal(open('MISSING'), undefined)
})
