import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadBomValueClassifier } from '../../src/core/ecad/EcadBomValueClassifier.mjs'

/**
 * Classifies one value for a part with the given designator.
 * @param {string} value BOM value text.
 * @param {string} [designator] Part designator.
 * @param {string} [componentType] Semantic component type.
 * @returns {{ quantity: string, rank: number, magnitude: number | null, text: string }}
 */
function classify(value, designator = '', componentType = '') {
    return EcadBomValueClassifier.classify(value, {
        componentType,
        designators: designator ? [designator] : []
    })
}

test('EcadBomValueClassifier reads unitless values through the part class', () => {
    assert.deepEqual(
        [
            classify('470', 'R1'),
            classify('10k', 'R2'),
            classify('1M', 'R3'),
            classify('100n', 'C1'),
            classify('10u', 'C2'),
            classify('27p', 'C3'),
            classify('10u', 'L1')
        ].map((entry) => [entry.quantity, entry.magnitude]),
        [
            ['resistance', 470],
            ['resistance', 10000],
            ['resistance', 1000000],
            ['capacitance', 1e-7],
            ['capacitance', 1e-5],
            ['capacitance', 2.7e-11],
            ['inductance', 1e-5]
        ]
    )
})

test('EcadBomValueClassifier prefers the semantic component type over designators', () => {
    assert.equal(classify('100n', 'X7', 'capacitor').quantity, 'capacitance')
    assert.equal(classify('10k', '', 'resistor').quantity, 'resistance')
})

test('EcadBomValueClassifier reads explicit units without part context', () => {
    assert.deepEqual(
        [
            classify('22pF'),
            classify('10 kΩ'),
            classify('4.7 kOhm'),
            classify('10uH'),
            classify('16MHz'),
            classify('32.768kHz'),
            classify('500mA'),
            classify('+5V'),
            classify('0.25W')
        ].map((entry) => [entry.quantity, entry.magnitude]),
        [
            ['capacitance', 2.2e-11],
            ['resistance', 10000],
            ['resistance', 4700],
            ['inductance', 1e-5],
            ['frequency', 16000000],
            ['frequency', 32768],
            ['current', 0.5],
            ['voltage', 5],
            ['power', 0.25]
        ]
    )
})

test('EcadBomValueClassifier reads letters that replace the decimal point', () => {
    assert.deepEqual(
        [
            classify('4k7', 'R1'),
            classify('4R7'),
            classify('0R'),
            classify('2u2', 'C1'),
            classify('3V3'),
            classify('4,7k', 'R2')
        ].map((entry) => [entry.quantity, entry.magnitude]),
        [
            ['resistance', 4700],
            ['resistance', 4.7],
            ['resistance', 0],
            ['capacitance', 2.2e-6],
            ['voltage', 3.3],
            ['resistance', 4700]
        ]
    )
})

test('EcadBomValueClassifier gives equal magnitudes to equal values', () => {
    assert.equal(
        classify('100n', 'C1').magnitude,
        classify('0.1uF', 'C2').magnitude
    )
    assert.equal(
        classify('1k', 'R1').magnitude,
        classify('1000', 'R2').magnitude
    )
})

test('EcadBomValueClassifier finds the value among ratings and part numbers', () => {
    assert.deepEqual(
        [
            classify('100uF 16V partcode', 'C1'),
            classify('50V 100n', 'C2'),
            classify('0.1uF,50V', 'C3'),
            classify('100nF_50V', 'C4'),
            classify('10K 1%', 'R1')
        ].map((entry) => [entry.quantity, entry.magnitude]),
        [
            ['capacitance', 1e-4],
            ['capacitance', 1e-7],
            ['capacitance', 1e-7],
            ['capacitance', 1e-7],
            ['resistance', 10000]
        ]
    )
})

test('EcadBomValueClassifier keeps unreadable values in the group of their part', () => {
    assert.deepEqual(
        [classify('DNF', 'R1'), classify('pkg_c_0402', 'C1')].map((entry) => [
            entry.quantity,
            entry.magnitude
        ]),
        [
            ['resistance', null],
            ['capacitance', null]
        ]
    )
})

test('EcadBomValueClassifier does not read part numbers as values', () => {
    assert.deepEqual(
        ['1N4148', '74HC595', '2N7002', 'MCU_12', '2.54mm', 'GND'].map(
            (value) => classify(value).quantity
        ),
        ['text', 'text', 'text', 'text', 'text', 'text']
    )
    assert.equal(classify('').quantity, 'empty')
    assert.equal(classify('0603').quantity, 'number')
})

test('EcadBomValueClassifier lets an explicit unit override the part class', () => {
    const bead = classify('600R@100MHz', 'L1')

    assert.equal(bead.quantity, 'resistance')
    assert.equal(bead.magnitude, 600)
})

test('EcadBomValueClassifier orders quantities before magnitudes', () => {
    const ordered = [
        classify('10u', 'C1'),
        classify('', 'J1'),
        classify('DNF', 'R1'),
        classify('MCU'),
        classify('100n', 'C2'),
        classify('10k', 'R2'),
        classify('0R', 'R3'),
        classify('10uH', 'L1')
    ]
        .sort((left, right) => EcadBomValueClassifier.compare(left, right))
        .map((entry) => entry.text)

    assert.deepEqual(ordered, [
        '0R',
        '10k',
        'DNF',
        '100n',
        '10u',
        '10uH',
        'MCU',
        ''
    ])
})

test('EcadBomValueClassifier keeps the quantity order when sorting descending', () => {
    const ordered = [
        classify('100n', 'C2'),
        classify('0R', 'R3'),
        classify('10u', 'C1'),
        classify('DNF', 'R1'),
        classify('10k', 'R2')
    ]
        .sort((left, right) => EcadBomValueClassifier.compare(left, right, -1))
        .map((entry) => entry.text)

    assert.deepEqual(ordered, ['10k', '0R', 'DNF', '10u', '100n'])
})
