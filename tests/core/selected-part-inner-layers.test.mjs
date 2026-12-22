import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/** Outer copper layers of Altium. */
const TOP = 1
const BOTTOM = 32

/**
 * Lists the copper layers of a stack from the top, as Altium numbers them.
 * @param {number} innerCount Number of inner layers.
 * @returns {number[]}
 */
function stackOf(innerCount) {
    return [
        TOP,
        ...Array.from({ length: innerCount }, (_, index) => TOP + 1 + index),
        BOTTOM
    ]
}

/**
 * Opens a made-up Altium board. Its part has a pad, a line, and a text on every
 * copper layer, which all state the place of their layer from the top.
 * @param {number} innerCount Number of inner layers.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<object[]>}
 */
async function openAltiumPart(innerCount, side) {
    const stack = stackOf(innerCount)
    const fields = stack.map(
        (layer, index) => `|LAYER${layer}NEXT=${stack[index + 1] || 0}`
    )
    const text = new TextEncoder().encode(fields.join('') + '\0')
    const length = new Uint8Array(4)
    new DataView(length.buffer).setUint32(0, text.length, true)
    return FakePartDocuments.open({
        'made/layers.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [
                    {
                        designator: 'U1',
                        footprint: 'LAND',
                        side,
                        pads: stack.map((layer, index) => ({
                            name: String(index),
                            x: index * 100,
                            y: 0,
                            layer
                        }))
                    }
                ],
                {
                    records: {
                        Board6: [length, text],
                        Tracks6: stack.map((layer, index) =>
                            FakeNativePcbDrawings.track(
                                { layer, width: 10 + index },
                                [
                                    [0, 100 + index * 50],
                                    [100, 100 + index * 50]
                                ]
                            )
                        ),
                        Texts6: stack.map((layer, index) =>
                            FakeNativePcbDrawings.text(
                                { layer },
                                [0, -100 - index * 100],
                                'R' + index
                            )
                        )
                    }
                }
            )
        )
    })
}

/**
 * Opens a made-up CircuitJSON board. Its part has a text on every copper layer,
 * which states the place of its layer from the top.
 * @param {number} innerCount Number of inner layers.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<object[]>}
 */
async function openCircuitJsonPart(innerCount, side) {
    const center = { x: 0, y: 0 }
    const layers = [
        'top',
        ...Array.from({ length: innerCount }, (_, i) => 'inner' + (i + 1)),
        'bottom'
    ]
    return FakePartDocuments.open({
        'made/part.json': JSON.stringify([
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center,
                width: 40,
                height: 40,
                thickness: 1.6,
                num_layers: layers.length
            },
            {
                type: 'source_component',
                source_component_id: 'source_u1',
                name: 'U1',
                ftype: 'simple_chip',
                footprint: 'LAND'
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'pcb_u1',
                source_component_id: 'source_u1',
                center,
                width: 5,
                height: 3,
                rotation: 0,
                layer: side
            },
            ...layers.map((layer, index) => ({
                type: 'pcb_copper_text',
                pcb_copper_text_id: 'text_' + index,
                pcb_component_id: 'pcb_u1',
                text: 'R' + index,
                layer,
                font: 'tscircuit2024',
                font_size: 1,
                anchor_position: { x: 0, y: index },
                anchor_alignment: 'center'
            }))
        ])
    })
}

/**
 * Exports the part as a KiCad footprint.
 * @param {object[]} documents Opened documents.
 * @returns {Promise<(type: string) => Array[]>} Lists the nodes of a type.
 */
async function kicadNodes(documents) {
    const result = await FakePartDocuments.export('kicad', documents)
    const root = result.tree(
        result.paths.find((path) => /^kicad\/[^/]+\.kicad_mod$/u.test(path))
    )
    return (type) => children(root, type)
}

/**
 * Names the copper layers of a library as KiCad puts them on a board. It
 * reverses all of them for a part on the bottom.
 * @param {number} innerCount Number of inner layers.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {string[]} Layers in the library, by their place from the top of the board.
 */
function libraryLayers(innerCount, side) {
    const names = [
        'F.Cu',
        ...Array.from({ length: innerCount }, (_, i) => `In${i + 1}.Cu`),
        'B.Cu'
    ]
    return side === 'bottom' ? names.reverse() : names
}

for (const innerCount of [2, 4]) {
    for (const side of ['top', 'bottom']) {
        const label = `${side} of ${innerCount + 2} layers`
        const layersOf = (nodes) => {
            const texts = nodes('fp_text')
                .filter((node) => /^R\d$/u.test(node[2]))
                .map((node) => [node[2], child(node, 'layer')[1]])
            return texts.sort().map(([, layer]) => layer)
        }

        test(
            'KiCad puts Altium copper back on its layer: ' + label,
            async () => {
                const nodes = await kicadNodes(
                    await openAltiumPart(innerCount, side)
                )
                const expected = libraryLayers(innerCount, side)

                assert.deepEqual(layersOf(nodes), expected)
                assert.deepEqual(
                    nodes('pad').map((pad) => [
                        String(pad[1]),
                        child(pad, 'layers')[1]
                    ]),
                    expected.map((layer, index) => [String(index), layer])
                )
                assert.deepEqual(
                    nodes('fp_line')
                        .filter((line) =>
                            child(line, 'layer')[1].endsWith('.Cu')
                        )
                        .map((line) => [
                            Math.round(
                                child(child(line, 'stroke'), 'width')[1] /
                                    0.0254
                            ),
                            child(line, 'layer')[1]
                        ])
                        .sort(([left], [right]) => left - right),
                    expected.map((layer, index) => [10 + index, layer])
                )
            }
        )

        test(
            'KiCad puts CircuitJSON texts back on their layer: ' + label,
            async () => {
                const nodes = await kicadNodes(
                    await openCircuitJsonPart(innerCount, side)
                )

                assert.deepEqual(
                    layersOf(nodes),
                    libraryLayers(innerCount, side)
                )
            }
        )
    }
}
