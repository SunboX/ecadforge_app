import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadPartSearchMatcher } from '../../src/core/ecad/EcadPartSearchMatcher.mjs'

/**
 * Made-up parts: designator, value, and further parameters. The part numbers
 * and package names are full of digits that also occur in values.
 */
const PARTS = [
    ['C1', '10uF / 6V', ['FK77X6KAY', 'PKG_0402_1005']],
    ['C2', '1nF', ['FK10B102KB', 'PKG_0402_1005']],
    ['C3', '100nF', ['FK10B104KB', 'PKG_0603_1608']],
    ['C10', '4.7uF', ['FK05A475', 'PKG_0402_1005']],
    ['R1', '1k', ['0603FK1001', 'SKU108301', 1000]],
    ['R2', '0.10', ['0603FKR100', 'SKU22']],
    ['U1', 'FK317', ['PKG-48']]
]

const TEXTS = PARTS.map(([designator, value, parameters]) =>
    EcadPartSearchMatcher.compose([designator, value], parameters)
)

/**
 * Lists the designators a query keeps.
 * @param {string} query Search query.
 * @returns {string[]}
 */
function kept(query) {
    const visible = EcadPartSearchMatcher.select(TEXTS, query)
    return PARTS.filter((_part, index) => visible[index]).map(([name]) => name)
}

test('EcadPartSearchMatcher keeps rows that contain every query term', () => {
    const texts = ['c1 c2 100n pkg_0402 ceramic']

    for (const [query, expected] of [
        ['', true],
        ['  0402  ', true],
        ['0402 100N', true],
        ['0402 10u', false]
    ]) {
        assert.deepEqual(
            EcadPartSearchMatcher.select(texts, query),
            [expected],
            query
        )
    }
    assert.deepEqual(EcadPartSearchMatcher.terms(' Pkg  100N '), [
        'pkg',
        '100n'
    ])
    assert.deepEqual(EcadPartSearchMatcher.select([], '10'), [])
})

test('EcadPartSearchMatcher looks short numbers up in designators and values', () => {
    assert.deepEqual(kept('10'), ['C1', 'C3', 'C10'])
    assert.deepEqual(kept('10u'), ['C1'])
    assert.deepEqual(kept('10uf'), ['C1'])
    assert.deepEqual(kept('100'), ['C3'])
    assert.deepEqual(kept('4.7'), ['C10'])
    assert.deepEqual(kept('317'), ['U1'])
    // Terms keep their meaning beside others.
    assert.deepEqual(kept('10 0402'), ['C1', 'C10'])
    assert.deepEqual(kept('c 10'), ['C1', 'C3', 'C10'])
})

test('EcadPartSearchMatcher starts a number neither inside another nor behind its decimal point', () => {
    const texts = ['210k', '0.10', '3,10', '10k', 'fk10', 'x.10'].map((value) =>
        EcadPartSearchMatcher.compose(['X', value], [])
    )

    assert.deepEqual(EcadPartSearchMatcher.select(texts, '10'), [
        false,
        false,
        false,
        true,
        true,
        true
    ])
    // The point of a term stands for itself, not for any character.
    assert.deepEqual(EcadPartSearchMatcher.select(['1.5k', '1x5k'], '1.5'), [
        true,
        false
    ])
})

test('EcadPartSearchMatcher finds a short number anywhere when no value has it', () => {
    assert.deepEqual(kept('104'), ['C3'])
    assert.deepEqual(kept('48'), ['U1'])
    assert.deepEqual(kept('108'), ['R1'])
    assert.deepEqual(kept('999'), [])
})

test('EcadPartSearchMatcher finds longer terms and names anywhere', () => {
    assert.deepEqual(kept('108301'), ['R1'])
    assert.deepEqual(kept('B102'), ['C2'])
    assert.deepEqual(kept('0402'), ['C1', 'C2', 'C10'])
    assert.deepEqual(kept('kb'), ['C2', 'C3'])
})

test('EcadPartSearchMatcher keeps line breaks of values out of the sections', () => {
    const text = EcadPartSearchMatcher.compose(['J1', 'Row\n10'], ['Fake\n22'])

    assert.equal(text, 'j1 row 10 \n fake 22')
    assert.deepEqual(EcadPartSearchMatcher.select([text], '10'), [true])
})
