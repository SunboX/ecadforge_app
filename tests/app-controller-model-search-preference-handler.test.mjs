import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerModelSearchPreferenceHandler } from '../src/AppControllerModelSearchPreferenceHandler.mjs'
import { AppState } from '../src/core/AppState.mjs'

/**
 * Creates a minimal PCB document with one missing model reference.
 * @returns {object}
 */
function createPcbDocument() {
    return {
        kind: 'pcb',
        fileName: 'fake-board.kicad_pcb',
        pcb: {
            boardOutline: {},
            components: [
                {
                    designator: 'U1',
                    modelPath: 'Package_FAKE.3dshapes/U1.step'
                }
            ]
        }
    }
}

test('AppControllerModelSearchPreferenceHandler resolves assets when enabling missing model search', async () => {
    const documentModel = createPcbDocument()
    const state = new AppState({
        activeView: '3d',
        documents: [{ id: 'board', documentModel }],
        activeDocumentId: 'board',
        sessionAssets: []
    })
    const requests = []
    const modelSearchService = {
        /**
         * @param {object} nextDocumentModel Active document model.
         * @param {{ enabled?: boolean, sessionAssets?: object[] }} options Lookup options.
         * @returns {Promise<object[]>}
         */
        async resolveSessionAssets(nextDocumentModel, options) {
            requests.push({ documentModel: nextDocumentModel, options })
            return [
                {
                    name: 'U1.step',
                    relativePath: 'Package_FAKE.3dshapes/U1.step',
                    file: new Uint8Array([1, 2, 3]),
                    format: 'step',
                    source: 'model-search',
                    componentKey: 'U1'
                }
            ]
        }
    }

    await AppControllerModelSearchPreferenceHandler.handle(
        true,
        state,
        modelSearchService
    )

    const snapshot = state.getSnapshot()
    assert.equal(snapshot.autoSearchMissingModels, true)
    assert.equal(requests.length, 1)
    assert.equal(requests[0].documentModel, documentModel)
    assert.deepEqual(requests[0].options, {
        enabled: true,
        sessionAssets: []
    })
    assert.equal(snapshot.sessionAssets.length, 1)
    assert.equal(
        snapshot.sessionAssets[0].relativePath,
        'Package_FAKE.3dshapes/U1.step'
    )
    assert.equal(snapshot.sessionAssets[0].source, 'model-search')
    assert.equal(snapshot.sessionAssets[0].componentKey, 'U1')
})

test('AppControllerModelSearchPreferenceHandler stores alias-only search results', async () => {
    const documentModel = createPcbDocument()
    const relativePath = 'Package_FAKE.3dshapes/U1.step'
    const state = new AppState({
        activeView: '3d',
        documents: [{ id: 'board', documentModel }],
        activeDocumentId: 'board',
        sessionAssets: [
            {
                name: 'U1.step',
                relativePath,
                file: new Uint8Array([1, 2, 3]),
                format: 'step',
                source: 'model-search',
                componentKey: 'U1',
                aliases: ['${MODEL_ROOT_A}/U1.wrl']
            }
        ]
    })
    const modelSearchService = {
        /**
         * Returns the same physical asset with one additional authored alias.
         * @param {object} _documentModel Active document model.
         * @param {{ sessionAssets?: object[] }} options Lookup options.
         * @returns {Promise<object[]>}
         */
        async resolveSessionAssets(_documentModel, options) {
            return [
                {
                    ...options.sessionAssets[0],
                    aliases: ['${MODEL_ROOT_B}/U1.wrl']
                }
            ]
        }
    }

    await AppControllerModelSearchPreferenceHandler.handle(
        true,
        state,
        modelSearchService
    )

    assert.deepEqual(state.getSnapshot().sessionAssets[0].aliases, [
        '${MODEL_ROOT_A}/U1.wrl',
        '${MODEL_ROOT_B}/U1.wrl'
    ])
})

test('AppControllerModelSearchPreferenceHandler filters session assets when disabling search', async () => {
    const documentModel = createPcbDocument()
    const foreignScope = Object.freeze({})
    const localAsset = {
        name: 'Local.step',
        relativePath: 'project/Local.step',
        file: new Uint8Array([1]),
        format: 'step',
        source: 'project'
    }
    const state = new AppState({
        activeView: '3d',
        documents: [{ id: 'board', documentModel }],
        activeDocumentId: 'board',
        autoSearchMissingModels: true,
        sessionAssets: [
            localAsset,
            {
                name: 'Foreign.step',
                relativePath: 'download/Foreign.step',
                file: new Uint8Array([2]),
                format: 'step',
                source: 'model-search',
                documentScope: foreignScope
            }
        ]
    })
    const requests = []
    const modelSearchService = {
        /**
         * Filters assets without performing a network lookup.
         * @param {object} nextDocumentModel Active document model.
         * @param {{ enabled?: boolean, sessionAssets?: object[] }} options Lookup options.
         * @returns {Promise<object[]>}
         */
        async resolveSessionAssets(nextDocumentModel, options) {
            requests.push({ documentModel: nextDocumentModel, options })
            return [localAsset]
        }
    }

    await AppControllerModelSearchPreferenceHandler.handle(
        false,
        state,
        modelSearchService
    )

    const snapshot = state.getSnapshot()
    assert.equal(snapshot.autoSearchMissingModels, false)
    assert.equal(requests.length, 1)
    assert.equal(requests[0].documentModel, documentModel)
    assert.equal(requests[0].options.enabled, false)
    assert.equal(snapshot.sessionAssets.length, 1)
    assert.equal(
        snapshot.sessionAssets[0].relativePath,
        localAsset.relativePath
    )
})

/**
 * Records the progress display and the message of one switch of the search.
 * @param {boolean} enabled Whether the search is switched on.
 * @param {(options: { onProgress?: (row: object) => void }) => Promise<object[]>} resolve Answer of the search.
 * @returns {Promise<string[]>} What the page showed, in order.
 */
async function recordFeedback(enabled, resolve) {
    const documentModel = createPcbDocument()
    const state = new AppState({
        activeView: '3d',
        documents: [{ id: 'board', documentModel }],
        activeDocumentId: 'board',
        autoSearchMissingModels: !enabled,
        sessionAssets: []
    })
    const shown = []

    await AppControllerModelSearchPreferenceHandler.handle(
        enabled,
        state,
        { resolveSessionAssets: (_document, options) => resolve(options) },
        {
            activity: {
                start: (key, operation) => {
                    shown.push('start ' + key + ' ' + operation)
                    return {
                        update: (nextKey, completed, total, _detail, part) =>
                            shown.push(
                                [nextKey, completed, total, part < 1].join(' ')
                            ),
                        finish: () => shown.push('finish')
                    }
                }
            },
            onNothingFound: () => shown.push('nothing found')
        }
    )
    return shown
}

test('switching on the model search shows how far it is', async () => {
    assert.deepEqual(
        await recordFeedback(true, async ({ onProgress }) => {
            onProgress({ stage: 'modelSearch', completed: 0, total: 1 })
            onProgress({ stage: 'modelSearch', completed: 1, total: 1 })
            return [
                {
                    name: 'U1.step',
                    relativePath: 'Package_FAKE.3dshapes/U1.step',
                    file: new Uint8Array([1]),
                    format: 'step',
                    source: 'model-search',
                    componentKey: 'U1'
                }
            ]
        }),
        [
            'start progress.modelSearch scene',
            'progress.modelSearch 0 1 true',
            'progress.modelSearch 1 1 true',
            'finish'
        ]
    )
})

test('a model search without a result says so', async () => {
    assert.deepEqual(await recordFeedback(true, async () => []), [
        'start progress.modelSearch scene',
        'nothing found',
        'finish'
    ])
})

test('a failed model search ends its progress display', async () => {
    assert.deepEqual(
        await recordFeedback(true, async () => {
            throw new Error('offline')
        }),
        ['start progress.modelSearch scene', 'finish']
    )
})

test('switching off the model search shows no progress and no message', async () => {
    assert.deepEqual(await recordFeedback(false, async () => []), [])
})
