import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const [TOP, BOTTOM] = [1, 32]
const MIL_PER_MM = 1000 / 25.4

/** Layers that the made-up boards have. Eight inner ones have a name of their own. */
const LAYER_COUNTS = [4, 12, 32]

/**
 * Lists the copper layers of a board from the top.
 * @param {number} count Number of layers.
 * @returns {string[]}
 */
function layersOf(count) {
    return [
        'F.Cu',
        ...Array.from({ length: count - 2 }, (_, i) => `In${i + 1}.Cu`),
        'B.Cu'
    ]
}

/**
 * Writes the copper that a made-up part has on every layer: a pad of 2 x 1 mm
 * and a line, whose width tells the layer.
 * @param {number} count Number of layers.
 * @returns {string}
 */
function copperOf(count) {
    return layersOf(count)
        .map(
            (layer, index) =>
                `(pad "${index + 1}" smd rect (at ${index * 3} 0) (size 2 1) (layers "${layer}"))
                (fp_line (start ${index * 3} 2) (end ${index * 3 + 1} 2)
                    (stroke (width ${0.2 + index / 100}) (type solid)) (layer "${layer}"))`
        )
        .join('')
}

/**
 * Opens a made-up KiCad board with one part that has copper on every layer.
 * @param {number} count Number of layers.
 * @param {boolean} [isBottom] Whether the part is on the bottom.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function openBoard(count, isBottom = false) {
    return FakePartDocuments.open({
        'made/deep.kicad_pcb': FakePartDocuments.board(
            [
                FakePartDocuments.footprint({
                    x: 45,
                    isBottom,
                    pads: [],
                    more: copperOf(count)
                })
            ],
            count - 2
        )
    })
}

/**
 * Opens the rows of a document once more, as from a saved CircuitJSON file.
 * @param {{ documentModel: object }[]} documents Opened documents.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function reopen([{ documentModel }]) {
    return FakePartDocuments.open({
        'made/deep.json': JSON.stringify(documentModel.model)
    })
}

/**
 * Counts the pads that the 3D view shows on each face.
 * @param {{ documentModel: object }[]} documents Opened documents.
 * @returns {{ top: number, bottom: number }}
 */
function facePads([{ documentModel }]) {
    const { pads } = EcadScene3dService.build(documentModel).detail
    const isOn = (size) => size > 0
    return {
        top: pads.filter((pad) => isOn(pad.sizeTopX)).length,
        bottom: pads.filter((pad) => isOn(pad.sizeBottomX)).length
    }
}

for (const count of LAYER_COUNTS) {
    test(`KiCad boards of ${count} layers open with all pads in size`, async () => {
        const [{ documentModel }] = await openBoard(count)
        const pads = documentModel.model.filter(
            (row) => row.type === 'pcb_smtpad'
        )

        assert.deepEqual(
            pads.map(({ width, height }) => [width, height]),
            layersOf(count).map(() => [2, 1])
        )
        assert.equal(pads.filter(({ layer }) => layer === 'top').length, 1)
        assert.equal(pads.filter(({ layer }) => layer === 'bottom').length, 1)
    })

    test(`the 3D view shows no inner copper of ${count} layers`, async () => {
        const expected = { top: 1, bottom: 1 }
        const documents = await openBoard(count)

        assert.deepEqual(facePads(documents), expected)
        assert.deepEqual(facePads(await reopen(documents)), expected)
    })

    for (const isBottom of [false, true]) {
        const side = isBottom ? 'bottom' : 'top'
        // KiCad reverses all copper layers of a part that it turns over.
        const expected = isBottom ? layersOf(count).reverse() : layersOf(count)

        test(`KiCad footprints keep all ${count} layers: ${side}`, async () => {
            const documents = await openBoard(count, isBottom)
            for (const opened of [documents, await reopen(documents)]) {
                const result = await FakePartDocuments.export('kicad', opened)
                const root = result.tree(
                    result.paths.find((path) =>
                        /^kicad\/[^/]+\.kicad_mod$/u.test(path)
                    )
                )
                const pads = children(root, 'pad').filter((pad) => pad[1])
                const lines = children(root, 'fp_line')
                    .map((line) => [
                        child(child(line, 'stroke'), 'width')[1],
                        child(line, 'layer')[1]
                    ])
                    .filter(([, layer]) => layer.endsWith('.Cu'))
                    .sort(([left], [right]) => left - right)

                assert.deepEqual(
                    pads
                        .map((pad) => [Number(pad[1]), child(pad, 'layers')[1]])
                        .sort(([left], [right]) => left - right),
                    expected.map((layer, index) => [index + 1, layer])
                )
                assert.deepEqual(
                    lines.map(([, layer]) => layer),
                    expected
                )
            }
        })
    }

    test(`Altium footprints keep all ${count} layers`, async () => {
        const result = await FakePartDocuments.export(
            'altium',
            await openBoard(count)
        )
        const path = result.paths.find((entry) => entry.endsWith('.PcbLib'))
        const { pads, tracks } = AltiumLibraryProbe.footprint(
            result.bytes(path)
        )
        const expected = layersOf(count).map((_, index) =>
            index === count - 1 ? BOTTOM : TOP + index
        )

        assert.deepEqual(
            pads
                .filter(({ number }) => number)
                .map(({ number, layer, width }) => [
                    Number(number),
                    layer,
                    Math.round(width / MIL_PER_MM)
                ])
                .sort(([left], [right]) => left - right),
            expected.map((layer, index) => [index + 1, layer, 2])
        )
        assert.deepEqual(
            tracks
                .filter(({ layer }) => layer >= TOP && layer <= BOTTOM)
                .sort((left, right) => left.width - right.width)
                .map(({ layer }) => layer),
            expected
        )
    })
}
