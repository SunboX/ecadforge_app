import assert from 'node:assert/strict'
import test from 'node:test'
import { FrozenDocumentCache } from '../src/core/FrozenDocumentCache.mjs'
import { NaturalTextOrder } from '../src/core/NaturalTextOrder.mjs'

test('FrozenDocumentCache computes a result once per frozen document', () => {
    const cache = new FrozenDocumentCache()
    const first = Object.freeze({ name: 'first' })
    const second = Object.freeze([])
    let count = 0
    const build = () => ({ count: (count += 1) })

    const result = cache.resolve(first, build)

    assert.equal(cache.resolve(first, build), result)
    assert.notEqual(cache.resolve(second, build), result)
    assert.equal(count, 2)
    // Results may be empty as well.
    assert.equal(
        cache.resolve(Object.freeze({}), () => undefined),
        undefined
    )
})

test('FrozenDocumentCache reads documents that may change every time', () => {
    const cache = new FrozenDocumentCache()
    const documentModel = { name: 'before' }
    const read = () => cache.resolve(documentModel, () => documentModel.name)

    assert.equal(read(), 'before')
    documentModel.name = 'after'
    assert.equal(read(), 'after')
    Object.freeze(documentModel)
    assert.equal(read(), 'after')

    for (const missing of [null, undefined, 'text', 7]) {
        assert.equal(
            cache.resolve(missing, () => 'built'),
            'built'
        )
    }
})

test('FrozenDocumentCache keeps the results of two caches apart', () => {
    const documentModel = Object.freeze({})
    const names = new FrozenDocumentCache()
    const sizes = new FrozenDocumentCache()

    assert.equal(
        names.resolve(documentModel, () => 'name'),
        'name'
    )
    assert.equal(
        sizes.resolve(documentModel, () => 3),
        3
    )
})

test('NaturalTextOrder sorts numbers in names by their value', () => {
    const names = ['R10', 'r2', 'C1', 'R1', 'N$12', 'N$2', '10k', '9k']

    assert.deepEqual(names.toSorted(NaturalTextOrder.compare), [
        '9k',
        '10k',
        'C1',
        'N$2',
        'N$12',
        'R1',
        'r2',
        'R10'
    ])
    assert.equal(NaturalTextOrder.compare('gnd', 'GND'), 0)
    assert.equal(
        NaturalTextOrder.compare('R2', 'R10'),
        'R2'.localeCompare('R10', undefined, {
            numeric: true,
            sensitivity: 'base'
        })
    )
})
