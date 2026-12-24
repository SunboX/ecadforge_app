import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'altium-toolkit/parser'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/** Outer copper layers of Altium. */
const TOP = 1
const BOTTOM = 32

/** Layer of Altium whose objects keep others away on all copper layers. */
const KEEPOUT_LAYER = 56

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
 * @param {(stack: number[]) => Record<string, Uint8Array[]>} [more] Builds further records of the part.
 * @returns {Promise<object[]>}
 */
async function openAltiumPart(innerCount, side, more = () => ({})) {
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
                        ),
                        ...more(stack)
                    }
                }
            )
        )
    })
}

/**
 * Opens the rows of a document once more, as from a saved CircuitJSON file.
 * @param {{ documentModel: object }[]} documents Opened documents.
 * @returns {Promise<object[]>}
 */
function reopen([{ documentModel }]) {
    return FakePartDocuments.open({
        'made/layers.json': JSON.stringify(documentModel.model)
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
    // Layers below the last one that CircuitJSON names state the one of KiCad.
    const named = (layer) => {
        const place = Number(layer.replace('inner', ''))
        return place > 8
            ? { layer: 'inner8', source_layer: `In${place}.Cu` }
            : { layer }
    }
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
                ...named(layer),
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

// CircuitJSON names eight inner layers, and KiCad has thirty.
for (const innerCount of [2, 4, 10, 30]) {
    for (const side of ['top', 'bottom']) {
        const label = `${side} of ${innerCount + 2} layers`
        const layersOf = (nodes) => {
            const texts = nodes('fp_text')
                .filter((node) => /^R\d+$/u.test(node[2]))
                .map((node) => [
                    Number(node[2].slice(1)),
                    child(node, 'layer')[1]
                ])
            return texts
                .sort(([left], [right]) => left - right)
                .map(([, layer]) => layer)
        }

        test(
            'KiCad puts Altium copper back on its layer: ' + label,
            async () => {
                const documents = await openAltiumPart(innerCount, side)
                const expected = libraryLayers(innerCount, side)

                for (const opened of [
                    documents,
                    await reopen(documents),
                    await FakePartDocuments.alone(documents)
                ]) {
                    const nodes = await kicadNodes(opened)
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
            }
        )

        test('Altium copper stays on its layer: ' + label, async () => {
            const result = await FakePartDocuments.export(
                'altium',
                await openAltiumPart(innerCount, side)
            )
            const { pads, tracks } = AltiumLibraryProbe.footprint(
                result.bytes(
                    result.paths.find((path) => path.endsWith('.PcbLib'))
                )
            )
            // Unlike KiCad, Altium turns the outer layers of a part over only.
            const [top, ...inner] = stackOf(innerCount)
            const bottom = inner.pop()
            const expected =
                side === 'bottom'
                    ? [bottom, ...inner, top]
                    : [top, ...inner, bottom]

            assert.deepEqual(
                pads
                    .map(({ number, layer }) => [Number(number), layer])
                    .sort(([left], [right]) => left - right),
                expected.map((layer, index) => [index, layer])
            )
            assert.deepEqual(
                tracks
                    .filter(({ layer }) => layer >= TOP && layer <= BOTTOM)
                    .sort((left, right) => left.width - right.width)
                    .map(({ layer }) => layer),
                expected
            )
        })

        test(
            'KiCad puts CircuitJSON texts back on their layer: ' + label,
            async () => {
                const documents = await openCircuitJsonPart(innerCount, side)

                for (const opened of [
                    documents,
                    await FakePartDocuments.alone(documents)
                ]) {
                    assert.deepEqual(
                        layersOf(await kicadNodes(opened)),
                        libraryLayers(innerCount, side)
                    )
                }
            }
        )
    }
}

for (const side of ['top', 'bottom']) {
    test(`arcs, areas, and keepouts of deep Altium layers: ${side}`, async () => {
        const { arc, fill, keepout, track } = FakeNativePcbDrawings
        const innerCount = 10
        // The size of every drawing tells its layer.
        const documents = await openAltiumPart(innerCount, side, (stack) => ({
            Arcs6: stack.map((layer, index) =>
                arc({ layer, width: 10 + index }, [500, 500], 50, [0, 90])
            ),
            Fills6: stack.map((layer, index) =>
                fill(
                    { layer },
                    [
                        [0, 0],
                        [100, 100 + index]
                    ],
                    0
                )
            ),
            Tracks6: [
                ...stack.map((layer, index) =>
                    keepout(
                        track({ layer, width: 10 + index }, [
                            [0, 0],
                            [0, 100]
                        ])
                    )
                ),
                keepout(
                    track({ layer: KEEPOUT_LAYER, width: 100 }, [
                        [0, 0],
                        [0, 100]
                    ])
                )
            ]
        }))
        const nodes = await kicadNodes(documents)
        const expected = libraryLayers(innerCount, side)
        const layerOf = (node) => child(node, 'layer')[1]
        const inOrder = (entries) =>
            entries
                .toSorted(([left], [right]) => left - right)
                .map(([, layer]) => layer)
        const span = (points, axis) => {
            const places = points.slice(1).map((point) => Number(point[axis]))
            return Math.max(...places) - Math.min(...places)
        }

        assert.deepEqual(
            inOrder(
                nodes('fp_arc').map((node) => [
                    Number(child(child(node, 'stroke'), 'width')[1]),
                    layerOf(node)
                ])
            ),
            expected
        )
        assert.deepEqual(
            inOrder(
                nodes('fp_poly')
                    .filter((node) => layerOf(node).endsWith('.Cu'))
                    .map((node) => [span(child(node, 'pts'), 2), layerOf(node)])
            ),
            expected
        )
        const keepouts = nodes('zone').map((node) => [
            span(child(child(node, 'polygon'), 'pts'), 1),
            (child(node, 'layers') || child(node, 'layer')).slice(1).join()
        ])
        assert.equal(keepouts.length, expected.length + 1)
        const [onAll, ...single] = keepouts.toSorted(
            ([left], [right]) => right - left
        )
        assert.deepEqual(inOrder(single), expected)
        assert.equal(onAll[1], libraryLayers(innerCount, 'top').join())

        // Altium has a layer of its own for keepouts on all copper layers.
        const result = await FakePartDocuments.export('altium', documents)
        const library = Parser.parse(
            {
                fileName: 'made.PcbLib',
                data: result
                    .bytes(
                        result.paths.find((path) => path.endsWith('.PcbLib'))
                    )
                    .slice()
            },
            { extensions: 'full' }
        ).extensions.altium.native.pcbLibrary.footprints[0]
        const layers = [...library.fills, ...library.regions]
            .filter(({ isKeepout }) => isKeepout)
            .map(({ layerId }) => layerId)
        assert.deepEqual(
            layers.toSorted((left, right) => left - right),
            [...stackOf(innerCount), KEEPOUT_LAYER].toSorted(
                (left, right) => left - right
            )
        )
    })
}
