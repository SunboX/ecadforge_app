import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'altium-toolkit/parser'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254
const [TOP, BOTTOM, KEEPOUT_LAYER] = [1, 32, 56]
const [TRACKS_ONLY, VIAS_AND_COPPER, PADS_ONLY, EVERYTHING] = [
    0x02, 0x05, 0x18, 0x1f
]

/** Place of the part on the fake board in mil. */
const PLACE = 100

/** Boxes that the keepouts of the fake part cover in its library, in mil. */
const BOXES = {
    line: [-110, 190, 110, 210],
    circle: [130, 80, 270, 220],
    fill: [-150, -130, -50, -70],
    area: [50, -200, 200, -50],
    everywhere: [-105, -305, 105, -295]
}

/**
 * Opens a fake native Altium board whose part has a keepout of each kind and
 * the same line as copper. On the bottom it is seen through the board.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function openAltiumPart(side) {
    const isTop = side === 'top'
    const at = (x, y) => [PLACE + (isTop ? x : -x), PLACE + y]
    const layer = isTop ? TOP : BOTTOM
    const { track, arc, fill, region, keepout } = FakeNativePcbDrawings
    const line = [at(-100, 200), at(100, 200)]
    const records = {
        Tracks6: [
            track({ layer, width: 20 }, line),
            keepout(track({ layer, width: 20 }, line), TRACKS_ONLY),
            keepout(
                track({ layer: KEEPOUT_LAYER }, [at(-100, -300), at(100, -300)])
            )
        ],
        Arcs6: [
            keepout(
                arc({ layer, width: 20 }, at(200, 150), 60, [0, 360]),
                VIAS_AND_COPPER
            )
        ],
        Fills6: [
            keepout(
                fill({ layer }, [at(-150, -130), at(-50, -70)], 0),
                PADS_ONLY
            )
        ],
        Regions6: [
            keepout(
                region({ layer }, [
                    at(50, -200),
                    at(200, -200),
                    at(200, -100),
                    at(125, -50),
                    at(50, -100)
                ])
            )
        ]
    }
    const pads = [
        { name: '1', x: at(-300, 0)[0], y: PLACE, sizes: [40] },
        { name: '2', x: at(300, 0)[0], y: PLACE, sizes: [40] }
    ]
    const parts = [{ designator: 'U1', footprint: 'LAND', side, pads }]
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer(parts, { records })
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
 * Measures the box around points.
 * @param {number[][]} points Points as pairs.
 * @returns {number[]} Left, lower, right, and upper end in whole mil.
 */
function boxOf(points) {
    return [Math.min, Math.max].flatMap((pick) =>
        [0, 1].map((axis) => Math.round(pick(...points.map((p) => p[axis]))))
    )
}

/**
 * Compares boxes, whatever their order. Round outlines may lose half a mil.
 * @param {number[][]} actual Boxes in mil.
 * @param {number[][]} expected Boxes in mil.
 * @returns {void}
 */
function assertBoxes(actual, expected) {
    const sorted = (boxes) =>
        boxes.toSorted(
            (left, right) => left[0] - right[0] || left[1] - right[1]
        )
    const pairs = sorted(actual).flat()
    assert.equal(actual.length, expected.length)
    for (const [index, value] of sorted(expected).flat().entries()) {
        assert.ok(
            Math.abs(pairs[index] - value) <= 1,
            JSON.stringify([sorted(actual), sorted(expected)])
        )
    }
}

for (const side of ['top', 'bottom']) {
    test(
        'KiCad footprints keep the keepouts of Altium parts: ' + side,
        async () => {
            const result = await FakePartDocuments.export(
                'kicad',
                await openAltiumPart(side)
            )
            const footprint = result.tree(
                result.paths.find((path) =>
                    /^kicad\/[^/]+\.kicad_mod$/u.test(path)
                )
            )
            const zones = children(footprint, 'zone').map((zone) => {
                const rules = child(zone, 'keepout')
                return {
                    layers: (
                        child(zone, 'layers') || child(zone, 'layer')
                    ).slice(1),
                    kept: rules
                        .slice(1)
                        .filter(([, state]) => state === 'not_allowed')
                        .map(([name]) => name)
                        .sort()
                        .join(),
                    // KiCad counts `y` down.
                    box: boxOf(
                        children(
                            child(child(zone, 'polygon'), 'pts'),
                            'xy'
                        ).map(([, x, y]) => [x / MILLIMETERS, -y / MILLIMETERS])
                    )
                }
            })
            const all = 'copperpour,pads,tracks,vias'

            assertBoxes(
                zones.map(({ box }) => box),
                Object.values(BOXES)
            )
            assert.deepEqual(
                zones.map(({ kept }) => kept).sort(),
                [all, all, 'copperpour,vias', 'pads', 'tracks'].sort()
            )
            const outer = zones.filter(({ layers }) => layers.length > 1)
            assert.equal(outer.length, 1)
            assertBoxes([outer[0].box], [BOXES.everywhere])
            for (const zone of zones) {
                if (zone !== outer[0]) assert.deepEqual(zone.layers, ['F.Cu'])
            }
            // The line of copper stays copper.
            assert.equal(
                children(footprint, 'fp_line').filter(
                    (line) => child(line, 'layer')[1] === 'F.Cu'
                ).length,
                1
            )
        }
    )

    test(
        'Altium footprints keep the keepouts of the part: ' + side,
        async () => {
            const footprint = await altiumFootprint(await openAltiumPart(side))
            const areas = [
                ...footprint.fills.map((fill) => ({
                    ...fill,
                    points: [
                        [fill.x1, fill.y1],
                        [fill.x2, fill.y2]
                    ]
                })),
                ...footprint.regions.map((region) => ({
                    ...region,
                    points: region.points.map(({ x, y }) => [x, y])
                }))
            ]

            assert.ok(areas.every(({ isKeepout }) => isKeepout))
            assertBoxes(
                areas.map(({ points }) => boxOf(points)),
                Object.values(BOXES)
            )
            assert.deepEqual(
                areas.map(({ layerId }) => layerId).sort(),
                [TOP, TOP, TOP, TOP, KEEPOUT_LAYER].sort()
            )
            // The line of copper stays copper.
            assert.equal(footprint.tracks.length, 1)
            assert.ok(!footprint.tracks[0].isKeepout)
        }
    )
}

/**
 * Exports a part with keepouts of its own as an Altium library.
 * @param {object[]} keepouts Keepout rows in millimeters.
 * @param {number} [layerCount] Number of copper layers of the board.
 * @returns {Promise<object>} Footprint of the library.
 */
async function footprintOfRows(keepouts, layerCount = 2) {
    const rows = [
        {
            type: 'pcb_board',
            pcb_board_id: 'board',
            center: { x: 0, y: 0 },
            width: 50,
            height: 50,
            num_layers: layerCount
        },
        {
            type: 'source_component',
            source_component_id: 'source',
            ftype: 'simple_chip',
            name: 'U1'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'part',
            source_component_id: 'source',
            center: { x: 0, y: 0 },
            layer: 'top',
            rotation: 0,
            width: 4,
            height: 4
        },
        {
            type: 'pcb_smtpad',
            pcb_smtpad_id: 'pad',
            pcb_component_id: 'part',
            layer: 'top',
            shape: 'rect',
            x: 0,
            y: 0,
            width: 1,
            height: 1
        },
        ...keepouts.map((row, index) => ({
            type: 'pcb_keepout',
            pcb_keepout_id: 'keepout-' + index,
            pcb_component_id: 'part',
            shape: 'rect',
            center: { x: 0, y: 0 },
            width: 2.54,
            height: 1.27,
            layers: ['top'],
            ...row
        }))
    ]
    return altiumFootprint(
        await FakePartDocuments.open({
            'made/part.circuit.json': JSON.stringify(rows)
        })
    )
}

test('keepouts on all copper layers go to the keepout layer of Altium', async () => {
    const places = async (layers, layerCount) => {
        const { fills } = await footprintOfRows([{ layers }], layerCount)
        assert.ok(fills.every(({ isKeepout }) => isKeepout))
        return fills
            .map(({ layerId }) => layerId)
            .sort((left, right) => left - right)
    }

    assert.deepEqual(await places(['top', 'bottom'], 2), [KEEPOUT_LAYER])
    assert.deepEqual(await places(['top', 'bottom'], 4), [TOP, BOTTOM])
    assert.deepEqual(await places(['top', 'inner1', 'inner2', 'bottom'], 4), [
        KEEPOUT_LAYER
    ])
    assert.deepEqual(await places(['inner2'], 4), [3])
})

test('round and turned keepouts keep their shape in Altium footprints', async () => {
    const { arcs, regions, fills } = await footprintOfRows([
        { shape: 'circle', radius: 2.54 },
        { ccw_rotation: 45 }
    ])
    const [circle] = arcs

    assert.equal(fills.length, 0)
    assert.equal(circle.isKeepout, true)
    // Its stroke covers the circle from the center to its edge.
    assert.equal(Math.round(circle.radius - circle.width / 2), 0)
    assert.equal(Math.round(circle.radius + circle.width / 2), 100)
    assert.equal(regions[0].isKeepout, true)
    assertBoxes(
        [boxOf(regions[0].points.map(({ x, y }) => [x, y]))],
        [[-53, -53, 53, 53]]
    )
})

test('a keepout that only keeps footprints away has no counterpart in Altium', async () => {
    const { fills } = await footprintOfRows([
        {
            keepout_targets: {
                tracks: false,
                vias: false,
                pads: false,
                copperpour: false,
                footprints: true
            }
        }
    ])

    assert.equal(fills.length, 0)
})
