import assert from 'node:assert/strict'
import test from 'node:test'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MIL = 0.0254

/** Copper of an invented pad, an L with a slanted side, `y` down as in KiCad. */
const LAND = [
    [-1, -1],
    [2, -1],
    [2, 0],
    [0.4, 0],
    [0.4, 1.5],
    [-1, 1]
]

/** Placements: side of the part, its angle, and the angle of the pad in it. */
const PLACES = [
    ['F', 0, 0],
    ['F', 30, 20],
    ['F', 90, 0],
    ['B', 0, 0],
    ['B', 30, 75]
]

/**
 * Turns a point of a pad into the frame of the exported footprint. KiCad counts
 * `y` down, Altium Designer up. A part on the bottom is turned over.
 * @param {number[]} point Point from the hole, before the pad is turned.
 * @param {string} side Side of the part.
 * @param {number} turn Angle of the pad in its footprint.
 * @returns {number[]}
 */
function inLibrary([x, y], side, turn) {
    const radians = (turn * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    const [right, up] = [x * cos + y * sin, x * sin - y * cos]
    return side === 'B' ? [right, 0 - up] : [right, up]
}

/**
 * Exports the only part of an invented KiCad board for Altium Designer.
 * @param {string} pad Shape, size, and further nodes of the pad.
 * @param {{ kind?: string, side?: string, rotation?: number, turn?: number, layers?: string, innerLayers?: number }} [options] Kind of the pad, side and angle of the part, angle of the pad in it, and layers.
 * @returns {Promise<ReturnType<typeof AltiumLibraryProbe.footprint>>}
 */
async function exported(pad, options = {}) {
    const { kind = 'smd', side = 'F', rotation = 0, turn = 0 } = options
    const { innerLayers = 0 } = options
    const layers =
        options.layers ??
        (kind === 'smd'
            ? `"${side}.Cu" "${side}.Mask" "${side}.Paste"`
            : '"*.Cu" "*.Mask"')
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(
            [
                `(footprint "Made:Land" (layer "${side}.Cu") (at 60 60 ${rotation})
                    (property "Reference" "U1" (at 0 -9) (layer "${side}.SilkS"))
                    (pad "7" ${kind} ${pad} (at 0 0 ${rotation + turn})
                        (layers ${layers})))`
            ],
            innerLayers
        )
    })
    const result = await FakePartDocuments.export('altium', documents)
    const path = result.paths.find((name) => name.endsWith('.PcbLib'))
    return AltiumLibraryProbe.footprint(result.bytes(path))
}

/**
 * Writes a pad whose copper is `LAND`.
 * @param {string} [more] Further nodes, such as a drill.
 * @returns {string}
 */
function land(more = '') {
    const points = LAND.map(([x, y]) => `(xy ${x} ${y})`).join(' ')
    return `custom (size 0.4 0.4) ${more}
        (options (clearance outline) (anchor circle))
        (primitives (gr_poly (pts ${points}) (width 0) (fill yes)))`
}

/**
 * Checks two points in millimeters.
 * @param {number[]} actual Point.
 * @param {number[]} expected Point.
 * @param {string} [message] What was checked.
 * @returns {void}
 */
function assertPoint(actual, expected, message = '') {
    assert.ok(
        Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < 0.002,
        `${message} ${actual} instead of ${expected}`
    )
}

/**
 * Checks that an area has the stated corners, wherever it starts.
 * @param {{ x: number, y: number }[]} points Corners in mil.
 * @param {number[][]} expected Corners in millimeters.
 * @param {string} message What was checked.
 * @returns {void}
 */
function assertArea(points, expected, message) {
    assert.equal(points.length, expected.length, message)
    for (const corner of expected) {
        const nearest = points
            .map(({ x, y }) => [x * MIL, y * MIL])
            .sort(
                (a, b) =>
                    Math.hypot(a[0] - corner[0], a[1] - corner[1]) -
                    Math.hypot(b[0] - corner[0], b[1] - corner[1])
            )[0]
        assertPoint(nearest, corner, message)
    }
}

/**
 * Finds the center of the copper of a pad.
 * @param {object} pad Pad of the library.
 * @returns {number[]} Millimeters.
 */
function copperOf({ x, y, rotation, copperOffset }) {
    const radians = (rotation * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    return [
        (x + copperOffset.x * cos - copperOffset.y * sin) * MIL,
        (y + copperOffset.x * sin + copperOffset.y * cos) * MIL
    ]
}

test('surface pads of any shape keep their copper in Altium footprints', async () => {
    for (const [side, rotation, turn] of PLACES) {
        const message = `${side} ${rotation} ${turn}`
        const { pads, regions } = await exported(land(), {
            side,
            rotation,
            turn
        })
        const [pad] = pads

        assert.equal(pads.length, 1)
        assert.equal(pad.number, '7')
        assertPoint([pad.x * MIL, pad.y * MIL], [0, 0], message)
        // The pad gives the number and stays inside the copper.
        assert.ok(pad.isRound)
        assert.ok(Math.abs(pad.width * MIL - 0.8) < 0.001, message)
        assert.equal(pad.width, pad.height)
        assert.equal(regions.length, 1)
        assert.equal(regions[0].layer, 1)
        assert.equal(regions[0].hasMaskOpening, true)
        assert.equal(regions[0].hasPaste, true)
        assertArea(
            regions[0].points,
            LAND.map((point) => inLibrary(point, side, turn)),
            message
        )
    }
})

test('trapezoids and cut corners are areas, plain rectangles are pads', async () => {
    const trapezoid = await exported(
        'trapezoid (size 2.4 1.4) (rect_delta 0 0.4)'
    )
    const cut = await exported(
        'roundrect (size 2.4 1.4) (roundrect_rratio 0) (chamfer_ratio 0.1) (chamfer top_left)'
    )
    const round = await exported(
        'roundrect (size 2.4 1.4) (roundrect_rratio 0.25)',
        { turn: 30 }
    )
    const straight = await exported(
        'custom (size 1 1) (options (clearance outline) (anchor rect)) ' +
            '(primitives (gr_poly (pts (xy -1 -0.5) (xy 1 -0.5) (xy 1 0.5) (xy -1 0.5)) (width 0) (fill yes)))'
    )

    assertArea(
        trapezoid.regions[0].points,
        [
            [-1, 0.7],
            [1, 0.7],
            [1.4, -0.7],
            [-1.4, -0.7]
        ],
        'trapezoid'
    )
    assertArea(
        cut.regions[0].points,
        [
            [-1.06, 0.7],
            [1.2, 0.7],
            [1.2, -0.7],
            [-1.2, -0.7],
            [-1.2, 0.56]
        ],
        'cut corner'
    )
    assert.equal(round.regions.length, 0)
    assert.equal(round.pads[0].corner, 50)
    assert.equal(straight.regions.length, 0)
    assert.equal(straight.pads[0].isRound, false)
    assert.deepEqual(
        [straight.pads[0].width, straight.pads[0].height]
            .map((size) => Number((size * MIL).toFixed(3)))
            .sort(),
        [1, 2]
    )
})

test('paste stays away from pads without it', async () => {
    const { pads, regions } = await exported(land(), {
        layers: '"F.Cu" "F.Mask"'
    })

    assert.equal(pads[0].hasPaste, false)
    assert.equal(pads[0].hasMaskOpening, true)
    assert.equal(regions[0].hasPaste, false)
    assert.equal(regions[0].hasMaskOpening, true)
})

test('drilled pads of any shape have their copper on all layers', async () => {
    for (const [side, rotation, turn] of PLACES) {
        const message = `${side} ${rotation} ${turn}`
        const { pads, regions } = await exported(land('(drill 0.6)'), {
            kind: 'thru_hole',
            side,
            rotation,
            turn,
            innerLayers: 2
        })

        assert.equal(pads.length, 1)
        assert.equal(pads[0].layer, 74)
        assert.ok(Math.abs(pads[0].hole * MIL - 0.6) < 0.001, message)
        assertPoint([pads[0].x * MIL, pads[0].y * MIL], [0, 0], message)
        assert.deepEqual(
            regions.map(({ layer }) => layer),
            [1, 2, 3, 32]
        )
        // Inner layers have no mask, and holes get no paste.
        assert.deepEqual(
            regions.map(({ hasMaskOpening }) => hasMaskOpening),
            [true, false, false, true]
        )
        assert.ok(regions.every(({ hasPaste }) => !hasPaste))
        for (const { points } of regions) {
            assertArea(
                points,
                LAND.map((point) => inLibrary(point, side, turn)),
                message
            )
        }
    }
})

test('drilled pads have their copper on all inner layers of a large board', async () => {
    for (const innerLayers of [10, 30]) {
        const { regions } = await exported(land('(drill 0.6)'), {
            kind: 'thru_hole',
            innerLayers
        })

        assert.deepEqual(
            regions.map(({ layer }) => layer),
            [
                1,
                ...Array.from({ length: innerLayers }, (_, index) => index + 2),
                32
            ]
        )
    }
})

test('slots beside the middle keep their place in copper of any shape', async () => {
    for (const [side, rotation, turn] of PLACES) {
        const message = `${side} ${rotation} ${turn}`
        const { pads, regions } = await exported(
            'trapezoid (size 2.8 1.8) (rect_delta 0 0.4) (drill oval 0.9 0.5 (offset 0.3 -0.1))',
            { kind: 'thru_hole', side, rotation, turn }
        )
        const [pad] = pads
        const angle = pad.rotation + pad.holeRotation
        const along = inLibrary([1, 0], side, turn)
        const radians = (angle * Math.PI) / 180

        assertPoint([pad.x * MIL, pad.y * MIL], [0, 0], message)
        assert.ok(Math.abs(pad.holeLength * MIL - 0.9) < 0.001, message)
        // A slot looks the same after half a turn.
        assert.ok(
            Math.abs(
                Math.cos(radians) * along[1] - Math.sin(radians) * along[0]
            ) < 0.0001,
            `${message} ${angle}`
        )
        assert.equal(regions.length, 2)
        assertArea(
            regions[0].points,
            [
                [-0.9, -1],
                [1.5, -1],
                [1.9, 0.8],
                [-1.3, 0.8]
            ].map((point) => inLibrary(point, side, turn)),
            message
        )
    }
})

test('holes beside the middle of plain pads keep their place', async () => {
    const shapes = [
        ['rect (size 2.4 1.4)', '(drill 0.6 (offset 0.5 0.2))'],
        ['oval (size 2.4 1.4)', '(drill 0.6 (offset 0.5 0.2))'],
        ['circle (size 2 2)', '(drill 0.6 (offset 0.5 0.2))'],
        [
            'roundrect (size 2.4 1.4) (roundrect_rratio 0.25)',
            '(drill oval 0.5 0.9 (offset 0.5 0.2))'
        ]
    ]
    for (const [side, rotation, turn] of PLACES) {
        for (const [shape, drill] of shapes) {
            const message = `${shape} ${side} ${rotation} ${turn}`
            const { pads, regions } = await exported(`${shape} ${drill}`, {
                kind: 'thru_hole',
                side,
                rotation,
                turn
            })

            assert.equal(regions.length, 0, message)
            // Altium Designer places the pad by its hole and moves the copper.
            assertPoint([pads[0].x * MIL, pads[0].y * MIL], [0, 0], message)
            assertPoint(
                copperOf(pads[0]),
                inLibrary([0.5, 0.2], side, turn),
                message
            )
        }
    }
})

test('pads of CircuitJSON find their place inside their outline', async () => {
    // A frame open to the right, with nothing in the middle of its box.
    const outline = [
        [0, 0],
        [4, 0],
        [4, 1],
        [1, 1],
        [1, 3],
        [4, 3],
        [4, 4],
        [0, 4]
    ].map(([x, y]) => ({ x: 10 + x, y: 20 + y }))
    const documents = await FakePartDocuments.open({
        'made/part.circuit.json': JSON.stringify([
            {
                type: 'source_component',
                source_component_id: 'source',
                ftype: 'simple_chip',
                name: 'U1'
            },
            {
                type: 'pcb_board',
                pcb_board_id: 'board',
                center: { x: 10, y: 20 },
                width: 40,
                height: 40,
                thickness: 1.6,
                num_layers: 2
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'part',
                source_component_id: 'source',
                center: { x: 10, y: 20 },
                layer: 'top',
                rotation: 0,
                width: 8,
                height: 8
            },
            {
                type: 'pcb_smtpad',
                pcb_smtpad_id: 'pad',
                pcb_component_id: 'part',
                layer: 'top',
                shape: 'polygon',
                points: outline,
                port_hints: ['1']
            }
        ])
    })
    const result = await FakePartDocuments.export('altium', documents)
    const path = result.paths.find((name) => name.endsWith('.PcbLib'))
    const { pads, regions } = AltiumLibraryProbe.footprint(result.bytes(path))
    const [x, y] = [pads[0].x * MIL, pads[0].y * MIL]
    const radius = (pads[0].width * MIL) / 2
    const frame = outline.map((point) => [point.x - 10, point.y - 20])

    assertArea(regions[0].points, frame, 'frame')
    // The bars are 1 mm wide. The whole pad lies on copper, not between them.
    assert.ok(radius > 0.45, `${radius}`)
    for (let step = 0; step < 36; step += 1) {
        const angle = (step * Math.PI) / 18
        const [right, up] = [
            x + (radius - 0.001) * Math.cos(angle),
            y + (radius - 0.001) * Math.sin(angle)
        ]
        const isInBox = right > 0 && right < 4 && up > 0 && up < 4
        assert.ok(isInBox && (right < 1 || up < 1 || up > 3), `${right} ${up}`)
    }
})
