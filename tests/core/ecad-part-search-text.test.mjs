import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadPartSearchText } from '../../src/core/ecad/EcadPartSearchText.mjs'

/**
 * Checks the searchable text of several parameter values.
 * @param {[unknown, string][]} cases Values with their expected text.
 * @returns {void}
 */
function assertTexts(cases) {
    for (const [value, expected] of cases) {
        assert.equal(
            EcadPartSearchText.normalize(value),
            expected,
            String(value)
        )
    }
}

test('EcadPartSearchText keeps the name at the end of a path', () => {
    assertTexts([
        ['${LIB_DIR}/Parts.3dshapes/PKG_0603.step', 'pkg_0603'],
        ['$(LIB_DIR)/Parts.3dshapes/PKG-2.54.wrl', 'pkg-2.54'],
        ['Parts.3dshapes/PKG_0603.wrl', 'pkg_0603'],
        ['C:\\Models\\My Parts\\PKG 8.STEP', 'pkg 8'],
        ['\\\\server\\models\\PKG_8.x_t', 'pkg_8'],
        ['../models/PKG_8.3ds', 'pkg_8'],
        ['PKG_8.step', 'pkg_8'],
        ['power stage.kicad_sch', 'power stage'],
        ['Fake Parts.PcbLib', 'fake parts'],
        ['${LIB_DIR}/', '']
    ])
})

test('EcadPartSearchText keeps the name at the end of a link', () => {
    assertTexts([
        ['https://shop.example/item/SKU77.html', 'sku77'],
        ['https://shop.example/item/SKU77/?lang=de#top', 'sku77'],
        ['www.maker.example/files/FAKE-358.pdf', 'fake-358'],
        ['https://shop.example/', ''],
        ['https://shop.example', ''],
        ['file:///C:/files/FAKE358.pdf', 'fake358'],
        [
            'Dual amplifier (see https://maker.example/ds/FAKE358.pdf), DIP',
            'dual amplifier (see fake358), dip'
        ]
    ])
})

test('EcadPartSearchText drops the shared prefix of CircuitJSON type names', () => {
    assertTexts([
        ['simple_resistor', 'resistor'],
        ['simple_pin_header', 'pin_header'],
        ['Simple switch', 'simple switch']
    ])
})

test('EcadPartSearchText leaves part parameters with slashes and dots alone', () => {
    assertTexts([
        ['RES/0603/4.7K/1%', 'res/0603/4.7k/1%'],
        ['CON/6.35/FAKE-5012', 'con/6.35/fake-5012'],
        ['10uF / 10V', '10uf / 10v'],
        ['1n/6.3V', '1n/6.3v'],
        ['N/A', 'n/a'],
        ['/Power/', '/power/'],
        ['Lib:PKG_2x15_P2.54mm', 'lib:pkg_2x15_p2.54mm'],
        ['  Fake Parts Ltd ', 'fake parts ltd'],
        [4700, '4700'],
        [null, ''],
        [undefined, '']
    ])
})
