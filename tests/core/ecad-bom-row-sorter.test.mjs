import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadBomRowSorter } from '../../src/core/ecad/EcadBomRowSorter.mjs'

/**
 * Builds fake BOM rows that cover every sortable column.
 * @returns {object[]}
 */
function createRows() {
    return [
        {
            designators: ['R10'],
            quantity: 1,
            value: '10k',
            pattern: 'PKG_0603',
            source: 'Lib:R'
        },
        {
            designators: ['C1', 'C2', 'C3'],
            quantity: 3,
            value: '100n',
            pattern: 'PKG_0402',
            source: 'Lib:C'
        },
        {
            designators: ['R2', 'R3'],
            quantity: 2,
            value: '4k7',
            pattern: 'PKG_0402',
            source: 'Lib:R'
        },
        {
            designators: ['U1'],
            quantity: 1,
            value: 'MCU',
            pattern: 'PKG_QFN',
            source: ''
        },
        {
            designators: ['C10'],
            quantity: 1,
            value: '10u',
            pattern: 'PKG_0805',
            source: 'Lib:C'
        }
    ]
}

/**
 * Sorts the fake rows and returns the first designator of each row.
 * @param {string} column Column key.
 * @param {'asc' | 'desc'} direction Sort direction.
 * @returns {string[]}
 */
function sortedDesignators(column, direction) {
    return EcadBomRowSorter.sort(createRows(), { column, direction }).map(
        (row) => row.designators[0]
    )
}

test('EcadBomRowSorter sorts designators in natural order', () => {
    assert.deepEqual(sortedDesignators('designators', 'asc'), [
        'C1',
        'C10',
        'R2',
        'R10',
        'U1'
    ])
    assert.deepEqual(sortedDesignators('designators', 'desc'), [
        'U1',
        'R10',
        'R2',
        'C10',
        'C1'
    ])
})

test('EcadBomRowSorter sorts quantities numerically with designators as tie-breaker', () => {
    assert.deepEqual(sortedDesignators('quantity', 'asc'), [
        'C10',
        'R10',
        'U1',
        'R2',
        'C1'
    ])
    assert.deepEqual(sortedDesignators('quantity', 'desc'), [
        'C1',
        'R2',
        'C10',
        'R10',
        'U1'
    ])
})

test('EcadBomRowSorter groups values by type before sorting by magnitude', () => {
    assert.deepEqual(sortedDesignators('value', 'asc'), [
        'R2',
        'R10',
        'C1',
        'C10',
        'U1'
    ])
    assert.deepEqual(sortedDesignators('value', 'desc'), [
        'R10',
        'R2',
        'C10',
        'C1',
        'U1'
    ])
})

test('EcadBomRowSorter sorts text columns and keeps empty cells last', () => {
    assert.deepEqual(sortedDesignators('pattern', 'asc'), [
        'C1',
        'R2',
        'R10',
        'C10',
        'U1'
    ])
    assert.deepEqual(sortedDesignators('source', 'asc'), [
        'C1',
        'C10',
        'R2',
        'R10',
        'U1'
    ])
    assert.deepEqual(sortedDesignators('source', 'desc'), [
        'R2',
        'R10',
        'C1',
        'C10',
        'U1'
    ])
})

test('EcadBomRowSorter leaves the source rows untouched', () => {
    const rows = createRows()
    const sorted = EcadBomRowSorter.sort(rows, {
        column: 'value',
        direction: 'asc'
    })

    assert.notEqual(sorted, rows)
    assert.deepEqual(
        rows.map((row) => row.designators[0]),
        ['R10', 'C1', 'R2', 'U1', 'C10']
    )
})

test('EcadBomRowSorter falls back to designators for unknown columns', () => {
    assert.deepEqual(
        EcadBomRowSorter.normalizeSort({ column: 'missing' }, ['value']),
        { column: 'designators', direction: 'asc' }
    )
    assert.deepEqual(
        EcadBomRowSorter.normalizeSort({ column: 'value', direction: 'desc' }, [
            'value'
        ]),
        { column: 'value', direction: 'desc' }
    )
})

test('EcadBomRowSorter toggles the direction of the active column only', () => {
    const first = EcadBomRowSorter.toggleSort(
        EcadBomRowSorter.defaultSort,
        'value'
    )
    const second = EcadBomRowSorter.toggleSort(first, 'value')
    const third = EcadBomRowSorter.toggleSort(second, 'value')

    assert.deepEqual(first, { column: 'value', direction: 'asc' })
    assert.deepEqual(second, { column: 'value', direction: 'desc' })
    assert.deepEqual(third, { column: 'value', direction: 'asc' })
    assert.deepEqual(EcadBomRowSorter.toggleSort(second, 'quantity'), {
        column: 'quantity',
        direction: 'asc'
    })
})
