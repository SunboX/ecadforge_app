import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'altium-toolkit/parser'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const TOP = 1
const BOTTOM = 32
const MULTI_LAYER = 74

/** Numbers of the first planes. Altium counts them apart from signal layers. */
const [FIRST_PLANE, SECOND_PLANE] = [39, 40]

/** Copper layers from the top, with planes and with two layers out of turn. */
const STACKS = {
    'planes in between': [TOP, 2, FIRST_PLANE, 3, SECOND_PLANE, 4, BOTTOM],
    'layers out of turn': [TOP, 5, 3, 4, 2, BOTTOM],
    'more than eight inner layers': [
        TOP,
        2,
        FIRST_PLANE,
        3,
        4,
        9,
        6,
        7,
        8,
        5,
        SECOND_PLANE,
        10,
        11,
        BOTTOM
    ]
}

const { arc, fill, keepout, region, text, track } = FakeNativePcbDrawings

/**
 * Opens a made-up Altium board. Its part has one object of each kind on every
 * layer. The size of an object, or its text, tells the number of its layer. One
 * more pad is on all layers and has another size on the inner ones.
 * @param {number[]} stack Numbers of the copper layers from the top.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<object[]>}
 */
function openPart(stack, side) {
    const fields = stack.map(
        (layer, index) => `|LAYER${layer}NEXT=${stack[index + 1] || 0}`
    )
    const board = new TextEncoder().encode(fields.join('') + '\0')
    const length = new Uint8Array(4)
    new DataView(length.buffer).setUint32(0, board.length, true)
    const signals = stack.filter((layer) => layer <= BOTTOM)
    const each = (build) => stack.map((layer) => build(layer, 100 + layer))
    const pads = [
        ...stack.map((layer) => ({
            name: String(layer),
            x: layer * 100,
            y: 0,
            layer
        })),
        {
            name: 'ALL',
            x: -300,
            y: 0,
            layer: MULTI_LAYER,
            sizes: [60, 30, 50]
        }
    ]
    const line = (layer, size) =>
        track({ layer, width: size }, [
            [0, 0],
            [0, 500]
        ])
    const records = {
        Board6: [length, board],
        Tracks6: [
            ...each(line),
            ...signals.map((layer) => keepout(line(layer, 100 + layer)))
        ],
        Arcs6: each((layer, size) =>
            arc({ layer, width: size }, [500, 500], 300, [0, 90])
        ),
        Fills6: each((layer, size) =>
            fill(
                { layer },
                [
                    [0, 0],
                    [50, size]
                ],
                0
            )
        ),
        Regions6: each((layer, size) =>
            region({ layer }, [
                [0, 0],
                [50, 0],
                [25, size]
            ])
        ),
        Texts6: each((layer, size) =>
            text({ layer }, [0, size * 10], 'R' + size)
        )
    }
    return FakePartDocuments.open({
        'made/stack.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [{ designator: 'U1', footprint: 'LAND', side, pads }],
                { records }
            )
        )
    })
}

/**
 * Exports the part as an Altium library and reads its footprint.
 * @param {object[]} documents Opened documents.
 * @returns {Promise<object>}
 */
async function altiumFootprint(documents) {
    const result = await FakePartDocuments.export('altium', documents)
    const path = result.paths.find((entry) => entry.endsWith('.PcbLib'))
    return Parser.parse(
        { fileName: 'made.PcbLib', data: result.bytes(path).slice() },
        { extensions: 'full' }
    ).extensions.altium.native.pcbLibrary.footprints[0]
}

/**
 * Pairs the layer that every object of a footprint states by its size or text
 * with the layer it is on.
 * @param {object} footprint Footprint of an Altium library.
 * @returns {Record<string, number[][]>} Pairs by the kind of object.
 */
function layersOf(footprint) {
    const heightOf = (points) => {
        const places = points.map(({ y }) => y)
        return Math.max(...places) - Math.min(...places)
    }
    const widthOf = (points) => {
        const places = points.map(({ x }) => x)
        return Math.max(...places) - Math.min(...places)
    }
    const areas = [
        ...footprint.regions,
        ...footprint.fills.map((area) => ({
            ...area,
            points: [
                { x: area.x1, y: area.y1 },
                { x: area.x2, y: area.y2 }
            ]
        }))
    ]
    const pairs = (entries, sizeOf) =>
        entries
            .map((entry) => [Math.round(sizeOf(entry)) - 100, entry.layerId])
            .sort((left, right) => left[0] - right[0])
    const isCopper = ({ layerId }) => layerId <= BOTTOM || layerId >= 39
    return {
        pads: pairs(
            footprint.pads.filter(({ name }) => name !== 'ALL'),
            (pad) => 100 + Number(pad.name ?? pad.number)
        ),
        tracks: pairs(footprint.tracks.filter(isCopper), ({ width }) => width),
        arcs: pairs(footprint.arcs, ({ width }) => width),
        areas: pairs(
            areas.filter(({ isKeepout }) => !isKeepout),
            ({ points }) => heightOf(points)
        ),
        keepouts: pairs(
            areas.filter(({ isKeepout }) => isKeepout),
            ({ points }) => widthOf(points)
        ),
        texts: pairs(
            footprint.texts.filter(({ text: shown }) => /^R\d+$/u.test(shown)),
            ({ text: shown }) => Number(shown.slice(1))
        )
    }
}

for (const [name, stack] of Object.entries(STACKS)) {
    for (const side of ['top', 'bottom']) {
        test(`parts of Altium keep their layers: ${name}, ${side}`, async () => {
            const documents = await openPart(stack, side)
            // Altium turns over only the outer layers of a part.
            const numberOf = (layer) =>
                side === 'bottom' && [TOP, BOTTOM].includes(layer)
                    ? TOP + BOTTOM - layer
                    : layer
            const everywhere = [...stack]
                .sort((left, right) => left - right)
                .map((layer) => [layer, numberOf(layer)])
            const expected = everywhere.filter(([layer]) => layer <= BOTTOM)
            const reopened = await FakePartDocuments.open({
                'made/stack.json': JSON.stringify(
                    documents[0].documentModel.model
                )
            })
            const alone = await FakePartDocuments.alone(documents)
            for (const shown of [documents, reopened, alone]) {
                const footprint = await altiumFootprint(shown)
                const { areas, texts, ...others } = layersOf(footprint)
                for (const [kind, pairs] of Object.entries(others)) {
                    assert.deepEqual(pairs, expected, kind)
                }
                // A text on a plane is the same gap in it as on the board.
                assert.deepEqual(texts, everywhere)
                // The copper of a pad must not become a gap in a plane.
                assert.deepEqual(
                    footprint.pads
                        .filter(({ name }) => name === 'ALL')
                        .map(({ layerId }) => layerId)
                        .sort((left, right) => left - right),
                    expected.map(([layer]) => layer)
                )
                // A fill and a region of each layer.
                assert.deepEqual(
                    areas,
                    expected.flatMap((pair) => [pair, pair])
                )
            }
        })
    }
}

/**
 * Lists the texts of the exported KiCad files with their layers.
 * @param {object[]} documents Opened documents.
 * @param {RegExp} file Path of the file.
 * @returns {Promise<string[][]>} Text and layer, by their text.
 */
async function kicadTexts(documents, file) {
    const { child, children } = SExpressionTree
    const result = await FakePartDocuments.export('kicad', documents)
    const tree = result.tree(result.paths.find((path) => file.test(path)))
    const footprint =
        tree[0] === 'footprint' ? tree : children(tree, 'footprint')[0]
    return children(footprint, 'fp_text')
        .map((node) => [String(node[2]), String(child(node, 'layer')[1])])
        .filter(([shown]) => /^R\d+$/u.test(shown))
        .sort(([left], [right]) => left.localeCompare(right))
}

for (const side of ['top', 'bottom']) {
    test(`texts on planes are no copper in KiCad: ${side}`, async () => {
        const documents = await openPart(STACKS['planes in between'], side)
        const reopened = await FakePartDocuments.open({
            'made/stack.json': JSON.stringify(documents[0].documentModel.model)
        })
        const alone = await FakePartDocuments.alone(documents)
        for (const shown of [documents, reopened, alone]) {
            for (const file of [/\.kicad_mod$/u, /\.kicad_pcb$/u]) {
                const texts = await kicadTexts(shown, file)
                const comments = texts
                    .filter(([, layer]) => layer === 'Cmts.User')
                    .map(([name]) => name)

                assert.equal(texts.length, 7)
                assert.deepEqual(comments, [
                    'R' + (100 + FIRST_PLANE),
                    'R' + (100 + SECOND_PLANE)
                ])
                assert.ok(
                    texts.every(
                        ([name, layer]) =>
                            comments.includes(name) || layer.endsWith('.Cu')
                    )
                )
            }
        }
    })
}

/**
 * Opens a made-up CircuitJSON board whose part has a drilled pad with an outline
 * of its own.
 * @param {object} board Fields of the board row.
 * @returns {Promise<object[]>}
 */
function openDrilledPad(board) {
    const center = { x: 0, y: 0 }
    return FakePartDocuments.open({
        'made/part.json': JSON.stringify([
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center,
                width: 20,
                height: 20,
                thickness: 1.6,
                ...board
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
                layer: 'top'
            },
            {
                type: 'pcb_plated_hole',
                pcb_plated_hole_id: 'pad',
                pcb_component_id: 'pcb_u1',
                shape: 'hole_with_polygon_pad',
                hole_shape: 'circle',
                hole_diameter: 1,
                x: 0,
                y: 0,
                hole_offset_x: 0,
                hole_offset_y: 0,
                pad_outline: [
                    { x: -2, y: -1 },
                    { x: 2, y: -1 },
                    { x: 1, y: 1.5 },
                    { x: -1, y: 1.5 }
                ],
                layers: ['top', 'bottom'],
                port_hints: ['1']
            }
        ])
    })
}

for (const [name, board, layers] of [
    [
        'of Altium',
        {
            num_layers: 6,
            altium_copper_layer_ids: [TOP, 3, FIRST_PLANE, 2, 5, BOTTOM]
        },
        [TOP, 3, 2, 5, BOTTOM]
    ],
    ['of other sources', { num_layers: 6 }, [TOP, 2, 3, 4, 5, BOTTOM]]
]) {
    test(`copper of drilled pads is on every signal layer of boards ${name}`, async () => {
        const { pads, regions } = await altiumFootprint(
            await openDrilledPad(board)
        )

        assert.deepEqual(
            pads.map(({ layerId }) => layerId),
            [MULTI_LAYER]
        )
        // On a plane the area would be a gap in its copper.
        assert.deepEqual(
            regions.map(({ layerId }) => layerId),
            layers
        )
    })
}
