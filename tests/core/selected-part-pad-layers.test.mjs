import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadDocumentSummary } from '../../src/core/ecad/EcadDocumentSummary.mjs'
import { PcbPadLayers } from '../../src/core/PcbPadLayers.mjs'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const TOP = 1
const BOTTOM = 32
const ALL_LAYERS = 74

/** Four copper layers, of which the third signal layer comes first inside. */
const STACK =
    '|LAYER1NEXT=4|LAYER4NEXT=2|LAYER2NEXT=32|LAYER32NEXT=0' +
    '|LAYER1NAME=Top|LAYER32NAME=Bottom\0'

/** Pads of the part with their own layers. */
const PADS = [
    { name: '1', x: 100, y: 100 },
    { name: '2', x: 200, y: 100, layer: ALL_LAYERS },
    { name: '3', x: 300, y: 100, layer: 2 },
    { name: '4', x: 400, y: 100, layer: ALL_LAYERS, sizes: [60, 30, 50] }
]

/**
 * Opens a fake board with a part whose pads are on several layers.
 * @param {'top' | 'bottom'} [side] Side of the part.
 * @param {object[]} [pads] Pads of the part.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function openPart(side = 'top', pads = PADS) {
    const text = new TextEncoder().encode(STACK)
    const length = new Uint8Array(4)
    new DataView(length.buffer).setUint32(0, text.length, true)
    return FakePartDocuments.open({
        'made/layers.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [{ designator: 'U1', footprint: 'LAND', side, pads }],
                { records: { Board6: [length, text] } }
            )
        )
    })
}

/**
 * Exports the footprint for Altium Designer.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<[string, number, number][]>} Number, layer, and width of each pad.
 */
async function altiumPads(side) {
    const result = await FakePartDocuments.export(
        'altium',
        await openPart(side)
    )
    const path = result.paths.find((entry) => entry.endsWith('.PcbLib'))
    return AltiumLibraryProbe.footprint(result.bytes(path)).pads.map(
        ({ number, layer, width }) => [number, layer, Math.round(width)]
    )
}

test('Altium footprints keep the layers of pads without a hole', async () => {
    assert.deepEqual(await altiumPads('top'), [
        ['1', TOP, 40],
        // One pad, although the board has a row for each of its layers.
        ['2', ALL_LAYERS, 40],
        // Its own number, although another inner layer lies above.
        ['3', 2, 40],
        // A pad with other sizes inside needs a pad on every layer.
        ['4', TOP, 60],
        ['4', 4, 30],
        ['4', 2, 30],
        ['4', BOTTOM, 50]
    ])
})

test('oval pads on all layers stay one pad of the same shape', async () => {
    const size = [40, 60]
    const oval = { y: 100, layer: ALL_LAYERS, isRound: true }
    const documents = await openPart('top', [
        { ...oval, name: '1', x: 100, sizes: [size, size, size] },
        { ...oval, name: '2', x: 200, sizes: [size, size, size], rotation: 30 },
        { ...oval, name: '3', x: 300, sizes: [size, [30, 50], [20, 60]] }
    ])
    const result = await FakePartDocuments.export('altium', documents)
    const path = result.paths.find((entry) => entry.endsWith('.PcbLib'))
    const { pads } = AltiumLibraryProbe.footprint(result.bytes(path))

    assert.deepEqual(
        pads.map(({ number, layer, width, height, rotation }) => [
            number,
            layer,
            Math.round(width),
            Math.round(height),
            rotation
        ]),
        [
            ['1', ALL_LAYERS, 40, 60, 0],
            ['2', ALL_LAYERS, 40, 60, 30],
            // Other sizes below the top need a pad on every layer.
            ['3', TOP, 40, 60, 0],
            ['3', 4, 30, 50, 0],
            ['3', 2, 30, 50, 0],
            ['3', BOTTOM, 20, 60, 0]
        ]
    )
    assert.ok(pads.every(({ isRound }) => isRound))
})

test('footprints from the bottom keep one pad on all layers', async () => {
    const pads = await altiumPads('bottom')

    assert.deepEqual(
        pads.filter(([number]) => number === '2'),
        [['2', ALL_LAYERS, 40]]
    )
    assert.deepEqual(
        pads.filter(([number]) => number === '1'),
        [['1', TOP, 40]]
    )
})

test('KiCad footprints keep the layers of pads without a hole', async () => {
    const result = await FakePartDocuments.export('kicad', await openPart())
    const path = result.paths.find((entry) => entry.endsWith('.kicad_mod'))
    const usual = ['F.Cu', 'F.Paste', 'F.Mask']

    assert.deepEqual(
        SExpressionTree.children(result.tree(path), 'pad').map((pad) => [
            String(pad[1]),
            ...SExpressionTree.child(pad, 'layers').slice(1)
        ]),
        [
            ['1', ...usual],
            ['2', '*.Cu', '*.Mask'],
            ['3', 'In2.Cu'],
            ['4', ...usual],
            ['4', 'In1.Cu'],
            ['4', 'In2.Cu'],
            ['4', 'B.Cu', 'B.Paste', 'B.Mask']
        ]
    )
})

test('KiCad counts inner layers of parts on the bottom from there', async () => {
    const layersOf = async (isBottom, layers) => {
        const pads = layers.map(
            (layer, index) =>
                `(pad "${7 + index}" smd rect (at ${index * 2} 0) (size 1 1) (layers "${layer}"))`
        )
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board(
                [
                    FakePartDocuments.footprint({
                        isBottom,
                        pads: [],
                        more: pads.join(' ')
                    })
                ],
                4
            )
        })
        const result = await FakePartDocuments.export('kicad', documents)
        const path = result.paths.find((entry) => entry.endsWith('.kicad_mod'))
        return SExpressionTree.children(result.tree(path), 'pad')
            .filter((pad) => Number(pad[1]) >= 7)
            .map((pad) => SExpressionTree.child(pad, 'layers')[1])
    }

    assert.deepEqual(await layersOf(false, ['In1.Cu', 'In3.Cu']), [
        'In1.Cu',
        'In3.Cu'
    ])
    assert.deepEqual(await layersOf(true, ['In4.Cu', 'In2.Cu']), [
        'In1.Cu',
        'In3.Cu'
    ])
})

test('a pad counts once, however many layers it is on', async () => {
    const [{ documentModel }] = await openPart()

    assert.equal(EcadDocumentSummary.resolve(documentModel).padCount, 4)
})

test('pads on opposite sides with ports of their own stay two pads', () => {
    const pad = (layer) => ({
        type: 'pcb_smtpad',
        pcb_smtpad_id: 'pad-' + layer,
        pcb_port_id: 'port',
        layer,
        shape: 'rect',
        x: 0,
        y: 0,
        width: 1,
        height: 1
    })
    const rows = [
        {
            type: 'pcb_port',
            pcb_port_id: 'port',
            layers: ['top']
        },
        pad('top'),
        pad('bottom')
    ]

    assert.equal(PcbPadLayers.byPad(rows).length, 2)
    assert.deepEqual(PcbPadLayers.join(rows), rows)
})
