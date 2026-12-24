import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewGerberRenderSelectionStore } from '../../src/ui/AppViewGerberRenderSelectionStore.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const BOARD = 'document-0'
const WHOLE_BOARD = { renderMode: 'composite', layerId: '', layerIds: [] }

/**
 * Opens a Gerber package and returns functions that click its rows.
 * @returns {Promise<{ store: AppViewGerberRenderSelectionStore, click: (name: string, keepsOthers?: boolean) => object, files: (...names: string[]) => object }>}
 */
const openPackage = async () => {
    const documents = await FakeViewerPage.open(FakeGerberPackage.FILES)
    const [{ documentModel }] = documents
    const snapshot = { activeDocumentId: BOARD, documentModel, documents }
    const store = new AppViewGerberRenderSelectionStore()
    const layerId = (name) => FakeGerberPackage.layerId(documentModel, name)

    return {
        store,
        click: (name, keepsOthers) =>
            store.apply(
                {
                    documentId: BOARD,
                    renderMode: name ? 'separated' : 'composite',
                    layerId: name && layerId(name),
                    keepsOthers
                },
                snapshot
            ).selection,
        files: (...names) => ({
            renderMode: 'separated',
            layerId: layerId(names[0]),
            layerIds: names.map(layerId)
        })
    }
}

test('AppViewGerberRenderSelectionStore switches between Gerber files', async () => {
    const { store, click, files } = await openPackage()
    assert.equal(store.hasChosenFiles(BOARD), false)

    assert.deepEqual(click('F_Cu'), files('F_Cu'))
    assert.deepEqual(click('B_Mask'), files('B_Mask'))
    assert.equal(store.hasChosenFiles(BOARD), true)
    assert.deepEqual(store.snapshotValue(), { [BOARD]: files('B_Mask') })

    assert.deepEqual(click('B_Mask'), WHOLE_BOARD)
    assert.equal(store.hasChosenFiles(BOARD), false)
})

test('AppViewGerberRenderSelectionStore gathers Gerber files', async () => {
    const { click, files } = await openPackage()
    // The files keep the order of the package.
    const both = files('F_Cu', 'B_Cu')

    assert.deepEqual(click('B_Cu', true), files('B_Cu'))
    assert.deepEqual(click('F_Cu', true), both)
    assert.deepEqual(click('B_Cu', true), files('F_Cu'))
    assert.deepEqual(click('B_Cu', true), both)

    // A plain click on one of several files keeps that one alone.
    assert.deepEqual(click('B_Cu'), files('B_Cu'))
    assert.deepEqual(click('B_Cu', true), WHOLE_BOARD)
})

test('AppViewGerberRenderSelectionStore returns to the whole board', async () => {
    const { store, click } = await openPackage()
    click('F_Cu')

    assert.deepEqual(click(''), WHOLE_BOARD)
    assert.deepEqual(store.snapshotValue(), { [BOARD]: WHOLE_BOARD })

    click('F_Cu')
    // Files of a package that is not open, and rows without a document.
    assert.deepEqual(
        store.apply(
            { documentId: 'other', renderMode: 'separated', layerId: 'layer' },
            null
        ),
        { documentId: 'other', selection: WHOLE_BOARD }
    )
    assert.equal(store.apply({ renderMode: 'separated' }, null), null)
    assert.equal(store.hasChosenFiles(BOARD), true)
    assert.equal(store.hasChosenFiles('other'), false)
})
