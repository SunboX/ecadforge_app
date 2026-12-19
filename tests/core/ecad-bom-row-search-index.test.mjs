import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { EcadBomRowSearchIndex } from '../../src/core/ecad/EcadBomRowSearchIndex.mjs'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'

test('EcadBomRowSearchIndex indexes every parameter of a native BOM row', () => {
    const row = {
        designators: ['R1', 'R2'],
        quantity: 2,
        value: '10k',
        pattern: 'PKG_0402',
        source: 'Lib:R',
        supplierPartNumbers: { distributor: ['SKU-77'] },
        componentIcon: 'resistor'
    }
    const text = EcadBomRowSearchIndex.build({ bom: [row] }, [row]).get(row)

    for (const term of ['r1', 'r2', '10k', 'pkg_0402', 'lib:r', 'sku-77']) {
        assert.ok(text.includes(term), 'expected ' + term + ' in ' + text)
    }
    assert.ok(text.split(' ').includes('2'))
    assert.ok(!text.includes('resistor'))
})

test('EcadBomRowSearchIndex adds the parameters of the placed parts', () => {
    const row = { designators: ['C7'], quantity: 1, value: '100n' }
    const documentModel = {
        bom: [row],
        pcb: {
            components: [
                {
                    designator: 'C7',
                    componentIndex: 4711,
                    uniqueId: 'IDVALUE',
                    x: 1234.5,
                    layer: 'TOP',
                    description: 'Ceramic bypass part',
                    properties: { Vendor: 'Fake Parts Ltd', Tolerance: '10%' },
                    attributes: ['smd']
                },
                { designator: 'C8', description: 'Other part' }
            ]
        }
    }
    const text = EcadBomRowSearchIndex.build(documentModel, [row]).get(row)

    for (const term of [
        'top',
        'ceramic bypass part',
        'fake parts ltd',
        '10%',
        'smd'
    ]) {
        assert.ok(text.includes(term), 'expected ' + term + ' in ' + text)
    }
    assert.ok(!text.includes('idvalue'))
    assert.ok(!text.includes('4711'))
    assert.ok(!text.includes('1234.5'))
    assert.ok(!text.includes('other part'))
})

test('EcadBomRowSearchIndex adds the parameters of canonical source components', () => {
    const document = Parser.parse({
        fileName: 'bom.json',
        data: JSON.stringify([
            {
                type: 'source_component',
                source_component_id: 'source_r1',
                name: 'R1',
                ftype: 'simple_resistor',
                resistance: 4700,
                display_value: '4k7',
                manufacturer_part_number: 'FAKE-RES-4K7',
                supplier_part_numbers: { jlcpcb: ['SKU-4700'] }
            }
        ])
    })
    const rows = EcadDocumentBom.resolve(document)
    const text = EcadBomRowSearchIndex.resolve(document, rows).get(rows[0])

    for (const term of [
        'r1',
        '4700',
        '4k7',
        'fake-res-4k7',
        'sku-4700',
        'simple_resistor'
    ]) {
        assert.ok(text.includes(term), 'expected ' + term + ' in ' + text)
    }
    assert.ok(!text.includes('source_r1'))
    assert.equal(
        EcadBomRowSearchIndex.resolve(document, rows).get(rows[0]),
        text
    )
})

test('EcadBomRowSearchIndex adds the parameters of retained native parts', () => {
    const row = { designators: ['R1'], quantity: 1, value: '4k7' }
    const documentModel = {
        bom: [row],
        extensions: {
            fake: {
                native: {
                    schematic: {
                        components: [
                            { designator: 'R1', libReference: 'LIB_RES_SMALL' }
                        ]
                    },
                    pcb: {
                        components: [
                            {
                                designator: 'R1',
                                description: 'Thick film part'
                            },
                            { designator: 'R2', description: 'Unrelated part' }
                        ]
                    }
                }
            }
        }
    }
    const text = EcadBomRowSearchIndex.build(documentModel, [row]).get(row)

    assert.ok(text.includes('lib_res_small'))
    assert.ok(text.includes('thick film part'))
    assert.ok(!text.includes('unrelated part'))
})

test('EcadBomRowSearchIndex matches rows that contain every query term', () => {
    const text = 'c1 c2 100n pkg_0402 ceramic'

    assert.equal(EcadBomRowSearchIndex.matches(text, ''), true)
    assert.equal(EcadBomRowSearchIndex.matches(text, '  0402  '), true)
    assert.equal(EcadBomRowSearchIndex.matches(text, '0402 100N'), true)
    assert.equal(EcadBomRowSearchIndex.matches(text, '0402 10u'), false)
    assert.deepEqual(EcadBomRowSearchIndex.terms(' Pkg  100N '), [
        'pkg',
        '100n'
    ])
})
