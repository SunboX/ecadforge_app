import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadMissingModelSearchService } from '../../src/core/ecad/EcadMissingModelSearchService.mjs'

/**
 * Creates a PCB document whose parts refer to models that were not opened.
 * @param {...string} names Model names, one part each.
 * @returns {object}
 */
function createPcbDocument(...names) {
    return {
        kind: 'pcb',
        pcb: {
            components: names.map((name, index) => ({
                designator: 'U' + (index + 1),
                pattern: name,
                modelPath: 'models/' + name + '.step'
            }))
        }
    }
}

/**
 * Creates a source that knows the models of the given names and fails for
 * every other one.
 * @param {...string} known Known names.
 * @returns {{ searchComponents: (term: string) => Promise<object[]>, fetchComponentBundle: (id: string) => Promise<object> }}
 */
function createClient(...known) {
    return {
        searchComponents: async (term) => {
            const name = known.find((candidate) => term.includes(candidate))
            if (!name) throw new Error('unknown part')
            return [{ id: name, name }]
        },
        fetchComponentBundle: async (id) => ({
            id,
            models: [
                {
                    name: id + '.step',
                    format: 'step',
                    bytes: new TextEncoder().encode('ISO-10303-21;')
                }
            ]
        })
    }
}

/**
 * Verifies every part counts once it is looked up, found or not, and parts
 * that share a model count once.
 */
test('the model search reports how many parts are looked up', async () => {
    const service = new EcadMissingModelSearchService({
        client: createClient('FAKE_A', 'FAKE_C'),
        concurrencyLimit: 1
    })
    const rows = []

    const assets = await service.resolveSessionAssets(
        createPcbDocument('FAKE_A', 'FAKE_B', 'FAKE_A', 'FAKE_C'),
        { enabled: true, onProgress: (row) => rows.push(row) }
    )

    assert.equal(assets.length, 2)
    assert.deepEqual(rows, [
        { stage: 'modelSearch', completed: 0, total: 3 },
        { stage: 'modelSearch', completed: 1, total: 3 },
        { stage: 'modelSearch', completed: 2, total: 3 },
        { stage: 'modelSearch', completed: 3, total: 3 }
    ])
})

test('the model search reports nothing when there is nothing to look up', async () => {
    const service = new EcadMissingModelSearchService({
        client: createClient()
    })
    const rows = []

    await service.resolveSessionAssets(createPcbDocument(), {
        enabled: true,
        onProgress: (row) => rows.push(row)
    })
    await service.resolveSessionAssets(createPcbDocument('FAKE_A'), {
        enabled: false,
        onProgress: (row) => rows.push(row)
    })

    assert.deepEqual(rows, [])
})
