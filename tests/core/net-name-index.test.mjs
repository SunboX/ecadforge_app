import assert from 'node:assert/strict'
import test from 'node:test'
import { NetNameIndex } from '../../src/core/NetNameIndex.mjs'

/**
 * Builds the index of nets with a key and, where it differs, a raw name.
 * @param {...string[]} nets Keys and raw names.
 * @returns {NetNameIndex}
 */
const indexOf = (...nets) =>
    new NetNameIndex(nets.map(([key, rawName]) => ({ key, rawName })))

test('a net without a raw name is known by its key', () => {
    const nets = indexOf(['GND'], ['A_B', '/A-B'])

    assert.deepEqual(nets.keys, ['GND', 'A_B'])
    assert.equal(nets.rawName('GND'), 'GND')
    assert.equal(nets.rawName('A_B'), '/A-B')
    assert.equal(nets.rawName('UNKNOWN'), 'UNKNOWN')
    assert.equal(nets.keyOfRawName('GND'), 'GND')
    assert.equal(nets.keyOfRawName('/A-B'), 'A_B')
    // The key is not a name of the file, and spellings have to match.
    assert.equal(nets.keyOfRawName('A_B'), '')
    assert.equal(nets.keyOfRawName('/a-b'), '')
})

test('several rows of one net share the raw name that one of them states', () => {
    const nets = indexOf(['A_B'], ['', 'NONE'], ['A_B', '/A-B'], ['A_B'])

    assert.deepEqual(nets.keys, ['A_B'])
    assert.equal(nets.rawName('A_B'), '/A-B')
    assert.equal(nets.keyOfRawName('NONE'), '')
})

test('a request finds a net by its key first, then by its raw name', () => {
    const nets = indexOf(
        ['X', '/X'],
        ['X_2', 'X'],
        ['P3V3', '+3V3'],
        ['Reset', '/Reset'],
        ['RESET', '/~{RESET}'],
        ['RESET_2', '/RESET']
    )

    for (const [name, key] of [
        // A link holds the key, which may be the raw name of another net.
        ['X', 'X'],
        ['/X', 'X'],
        ['X_2', 'X_2'],
        ['+3V3', 'P3V3'],
        ['P3V3', 'P3V3'],
        ['~{RESET}', 'RESET'],
        ['/RESET', 'RESET_2'],
        // Upper and lower case count as long as a net fits exactly.
        ['Reset', 'Reset'],
        ['RESET', 'RESET'],
        ['reset', 'Reset'],
        ['reset_2', 'RESET_2'],
        ['missing', ''],
        ['/', ''],
        ['', '']
    ]) {
        assert.equal(nets.find(name), key, name)
    }
})

test('nets of two documents belong together by their raw names', () => {
    const board = indexOf(
        ['GND'],
        ['A_B', '/A-B'],
        ['A_B_2', '/A_B'],
        ['P3V3', '+3V3']
    )
    const sheet = indexOf(
        ['A_B'],
        ['A_B_2', 'A-B'],
        ['P3V3', '+3V3'],
        ['gnd'],
        ['ONLY']
    )

    for (const [key, partner] of [
        ['GND', 'gnd'],
        ['A_B', 'A_B_2'],
        ['A_B_2', 'A_B'],
        ['P3V3', 'P3V3']
    ]) {
        assert.equal(board.counterpart(key, sheet), partner, key)
        assert.equal(sheet.counterpart(partner, board), key, partner)
    }
    assert.equal(sheet.counterpart('ONLY', board), '')
})

test('equal keys join nets only if no raw name says otherwise', () => {
    const board = indexOf(['A_B', '/A-B'], ['P3V3', '+3V3'])

    // A document without raw names, such as a board from another program.
    assert.equal(board.counterpart('P3V3', indexOf(['P3V3'])), 'P3V3')
    assert.equal(indexOf(['P3V3']).counterpart('P3V3', board), 'P3V3')
    // The net with the same key belongs to another net of the board.
    const other = indexOf(['A_B', 'A.B'], ['A_B_2', 'A_B'])
    assert.equal(
        indexOf(['A_B', '/A-B'], ['A_B_2', '/A.B']).counterpart('A_B', other),
        ''
    )
})

test('nets that differ only in case have the same counterpart', () => {
    const board = indexOf(['RESET', '/RESET'], ['Reset', '/Reset'])
    const sheet = indexOf(['reset'])

    assert.equal(board.counterpart('RESET', sheet), 'reset')
    assert.equal(board.counterpart('Reset', sheet), 'reset')
    assert.equal(sheet.counterpart('reset', board), 'RESET')
})

test('the numbers of unnamed nets join no documents', () => {
    const sheet = indexOf(['UnknownNet1'], ['UnknownNet2'], ['UnknownNet'])
    const other = indexOf(['UnknownNet1'], ['UnknownNet2'], ['UnknownNet'])

    // Every sheet counts from one, whatever its first net connects.
    assert.equal(sheet.counterpart('UnknownNet1', other), '')
    assert.equal(sheet.counterpart('UnknownNet2', other), '')
    assert.equal(sheet.counterpart('UnknownNet', other), 'UnknownNet')
})
