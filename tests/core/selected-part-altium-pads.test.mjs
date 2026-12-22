import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const FORMATS = ['kicad', 'altium', 'circuitjson']

/**
 * Places pads side by side.
 * @param {string[]} names Names of the pads.
 * @returns {{ name: string, x: number, y: number }[]}
 */
function pads(names) {
    return names.map((name, index) => ({ name, x: 100 + index * 100, y: 100 }))
}

/**
 * Opens a fake native Altium board, on which `U2` is the second part, and a
 * fake native sheet that draws `U2`.
 * @param {{ padNames: string[], pinNumbers: string[], side?: 'top' | 'bottom' }} options Pads and pins of the part, and its side of the board.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function openPart({ padNames, pinNumbers, side = 'top' }) {
    const board = createNativePcbBuffer([
        { designator: 'U1', footprint: 'BOX', pads: pads(['1', '2', '3']) },
        { designator: 'U2', footprint: 'LAND', side, pads: pads(padNames) }
    ])
    const sheet = createNativeSchematicBuffer([
        ...createNativeSheetRecords(400, 300),
        '|RECORD=1|LibReference=BOX|DesignItemId=BOX|PartCount=2' +
            '|DisplayModeCount=1|OwnerPartId=-1|CurrentPartId=1' +
            '|Location.X=200|Location.Y=100|UniqueID=MADE0001',
        ...pinNumbers.map(
            (number, index) =>
                '|RECORD=2|OwnerIndex=1|OwnerPartId=1|PinConglomerate=58' +
                `|PinLength=20|Location.X=180|Location.Y=${110 - index * 10}` +
                `|Name=PIN${index}|Designator=${number}`
        ),
        '|RECORD=34|OwnerIndex=1|IndexInSheet=-1|OwnerPartId=-1' +
            '|Location.X=180|Location.Y=125|FontID=1|Text=U2|Name=Designator'
    ])
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(board),
        'made/part.SchDoc': new Uint8Array(sheet)
    })
}

/**
 * Exports `U2` and returns the codes of the warnings.
 * @param {string} format Target format.
 * @param {object[]} documents Opened documents.
 * @returns {Promise<string[]>}
 */
async function warnings(format, documents) {
    const { manifest } = await FakePartDocuments.export(format, documents, {
        part: 'U2'
    })
    return manifest.diagnostics.map(({ code }) => code)
}

test('symbol and footprint of an Altium part have the same numbers', async () => {
    for (const side of ['top', 'bottom']) {
        const numbers = ['1', '2', 'A1']
        const documents = await openPart({
            padNames: numbers,
            pinNumbers: numbers,
            side
        })
        const result = await FakePartDocuments.export('kicad', documents, {
            part: 'U2'
        })
        const tree = (ending) =>
            result.tree(
                result.paths.find((path) =>
                    new RegExp('^kicad/[^/]+\\' + ending + '$', 'u').test(path)
                )
            )
        const [pins] = FakePartDocuments.pinsOf(tree('.kicad_sym'))
        const footprint = tree('.kicad_mod')
        const placed = FakePartDocuments.padsOf(footprint)

        assert.deepEqual(
            pins.map(([number]) => number),
            numbers,
            side
        )
        assert.deepEqual(
            placed.map(([number]) => number),
            numbers,
            side
        )
        // A library holds every footprint on the top side.
        for (const pad of SExpressionTree.children(footprint, 'pad')) {
            assert.ok(SExpressionTree.child(pad, 'layers').includes('F.Cu'))
        }
        for (const format of FORMATS) {
            assert.deepEqual(await warnings(format, documents), [], format)
        }
    }
})

test('the CircuitJSON of an Altium part joins every pin with its pad', async () => {
    const numbers = ['1', 'A1']
    const documents = await openPart({ padNames: numbers, pinNumbers: numbers })
    const result = await FakePartDocuments.export('circuitjson', documents, {
        part: 'U2'
    })
    const rows = JSON.parse(
        result.text(result.paths.find((path) => path.endsWith('.circuit.json')))
    )
    const pins = (type) =>
        rows
            .filter((row) => row.type === type)
            .map((row) => row.source_port_id)
            .sort()

    assert.equal(pins('source_port').length, 2)
    assert.deepEqual(pins('pcb_port'), pins('source_port'))
    assert.deepEqual(pins('schematic_port'), pins('source_port'))
})

test('several pins with the number of one pad are connected', async () => {
    const documents = await openPart({
        padNames: ['1', '2'],
        pinNumbers: ['1', '2', '2']
    })
    for (const format of FORMATS) {
        assert.deepEqual(await warnings(format, documents), [], format)
    }
})

test('pads without a name are reported and get no name', async () => {
    const documents = await openPart({
        padNames: ['', ''],
        pinNumbers: ['1', '2']
    })
    for (const format of FORMATS) {
        assert.deepEqual(
            await warnings(format, documents),
            ['selected_part_pads_without_number'],
            format
        )
    }

    const result = await FakePartDocuments.export('circuitjson', documents, {
        part: 'U2'
    })
    const placed = JSON.parse(
        result.text(result.paths.find((path) => path.endsWith('.circuit.json')))
    ).filter((row) => row.type === 'pcb_smtpad')
    assert.equal(placed.length, 2)
    for (const pad of placed) {
        assert.deepEqual(pad.port_hints, [])
        assert.ok(!pad.number)
    }
})

test('pads without a name give the symbol of a board no made-up pins', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer([
                {
                    designator: 'U2',
                    footprint: 'LAND',
                    pads: pads(['1', '', ''])
                }
            ])
        )
    })
    const result = await FakePartDocuments.export('kicad', documents, {
        part: 'U2'
    })
    const numbers = (ending, pattern) =>
        [
            ...result
                .text(result.paths.find((path) => path.endsWith(ending)))
                .matchAll(pattern)
        ].map(([, number]) => number)

    assert.deepEqual(numbers('.kicad_mod', /\(pad\s+"([^"]*)"/gu), [
        '1',
        '',
        ''
    ])
    assert.deepEqual(numbers('.kicad_sym', /\(number\s+"([^"]*)"/gu), ['1'])
})

test('pads whose numbers no pin has are no pads without a number', async () => {
    const documents = await openPart({
        padNames: ['1', '2'],
        pinNumbers: ['A1', 'A2']
    })
    for (const format of FORMATS) {
        assert.deepEqual(
            await warnings(format, documents),
            ['selected_part_pins_without_pad'],
            format
        )
    }
})
