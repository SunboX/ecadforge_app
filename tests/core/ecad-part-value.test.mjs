import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadPartValue } from '../../src/core/ecad/EcadPartValue.mjs'

test('sheet and board may write one value in different ways', () => {
    for (const [left, right] of [
        ['4k7', '4.7k'],
        ['100n', '0.1uF'],
        ['0,1µF', '100nF 50V'],
        ['10K', 'RES_0402_10k_1%'],
        ['LED green', 'GREEN_LED_0603'],
        ['QX-4711', 'qx 4711'],
        // A part number may lack the letters of the packing.
        ['QX4711', 'MADE_QX4711BTR']
    ]) {
        assert.ok(EcadPartValue.isAlike(left, right), left + ' ' + right)
        assert.ok(EcadPartValue.isAlike(right, left), right + ' ' + left)
    }
})

test('values of other parts are told apart', () => {
    for (const [left, right] of [
        ['4k7', '47k'],
        ['1u', '1M'],
        ['100n', '100p'],
        ['QX4711', 'QX4712'],
        ['LED', 'LEDGE'],
        ['10k', 'QX4711 10MHz'],
        // Too short to be the start of a part number.
        ['QX1', 'QX1234'],
        ['QX4711', '']
    ]) {
        assert.ok(!EcadPartValue.isAlike(left, right), left + ' ' + right)
        assert.ok(!EcadPartValue.isAlike(right, left), right + ' ' + left)
    }
})

test('marks and variables state no value', () => {
    for (const text of ['', '~', '-', '*', '?', '=Value', '${VALUE}']) {
        assert.ok(!EcadPartValue.isStated(text), text)
    }
    for (const text of ['0', '10k', 'Ω', 'not fitted']) {
        assert.ok(EcadPartValue.isStated(text), text)
    }
})
