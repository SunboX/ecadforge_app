import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

/** Place of the part on the invented boards. */
const PART = { x: 60, y: 40 }

/** Place of the pad in the footprint, `y` up. */
const PAD = [2, 1]

/** Copper from the pad, an L, so that every turn and mirrored drawing shows. */
const OUTLINE = [
    [-1, -1],
    [3, -1],
    [3, 0],
    [1, 0],
    [1, 2],
    [-1, 2]
]

/**
 * Removes the noise of a calculation from a length.
 * @param {number} value Length in millimeters.
 * @returns {number}
 */
function round(value) {
    return Number(value.toFixed(4)) + 0
}

/**
 * Turns a distance from `x` towards `y`.
 * @param {number[]} distance Distance.
 * @param {number} degrees Angle.
 * @returns {number[]}
 */
function turned([x, y], degrees) {
    const radians = (degrees * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    return [x * cos - y * sin, x * sin + y * cos]
}

/**
 * Builds the rows of an invented board whose only part has one drilled pad
 * with an outline of its own and a slot.
 * @param {{ kind: 'foreign' | 'earlier' | 'current', side?: 'top' | 'bottom', rotation?: number }} options Program that wrote the rows, and the placement of the part. The rows of other programs turn the pad by its own angle, those of KiCad state the outline as it lies on the board.
 * @returns {object[]}
 */
function boardRows({ kind, side = 'top', rotation = 0 }) {
    const isForeign = kind === 'foreign'
    const isBottom = side === 'bottom'
    // A part of KiCad turns over around its horizontal axis and counts y down.
    const flip = ([x, y]) =>
        !isBottom ? [x, y] : isForeign ? [0 - x, y] : [x, 0 - y]
    const onBoard = (distance) => {
        const [x, y] = turned(flip(distance), rotation)
        return isForeign ? [x, y] : [x, 0 - y]
    }
    const [padX, padY] = onBoard(PAD)
    const place = { x: PART.x + padX, y: PART.y + padY }
    const point = ([x, y]) => ({ x, y })
    const outline = {
        foreign: {
            pad_outline: OUTLINE.map((corner) => point(flip(corner))),
            ccw_rotation: rotation
        },
        earlier: {
            pad_outline: OUTLINE.map(onBoard).map(([x, y]) => ({
                x: place.x + x,
                y: place.y + y
            })),
            ccw_rotation: isBottom ? -rotation : rotation
        },
        current: {
            pad_outline: OUTLINE.map(onBoard).map(point),
            pad_outline_origin: 'position',
            hole_ccw_rotation: isBottom ? -rotation : rotation
        }
    }[kind]
    return [
        {
            type: 'source_project_metadata',
            name: 'made',
            software_used_string: isForeign ? '@tscircuit/core@0.0.1' : 'KiCad'
        },
        {
            type: 'pcb_board',
            pcb_board_id: 'board_1',
            center: { x: 60, y: 45 },
            width: 100,
            height: 90,
            thickness: 1.6,
            num_layers: 2
        },
        {
            type: 'source_component',
            source_component_id: 'source_u1',
            name: 'U1',
            ftype: 'simple_chip',
            footprint: 'LAND'
        },
        {
            type: 'source_port',
            source_port_id: 'source_port_1',
            source_component_id: 'source_u1',
            name: 'pin1',
            pin_number: 1
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_u1',
            source_component_id: 'source_u1',
            center: PART,
            width: 5,
            height: 5,
            layer: side,
            rotation
        },
        {
            type: 'pcb_port',
            pcb_port_id: 'pcb_port_1',
            source_port_id: 'source_port_1',
            pcb_component_id: 'pcb_u1',
            ...place,
            layers: ['top', 'bottom']
        },
        {
            type: 'pcb_plated_hole',
            pcb_plated_hole_id: 'hole_1',
            pcb_component_id: 'pcb_u1',
            pcb_port_id: 'pcb_port_1',
            shape: 'hole_with_polygon_pad',
            hole_shape: 'pill',
            hole_width: 1.6,
            hole_height: 0.6,
            hole_offset_x: 0,
            hole_offset_y: 0,
            ...place,
            ...outline,
            layers: ['top', 'bottom'],
            port_hints: ['1']
        }
    ]
}

/**
 * Opens an invented board.
 * @param {object} options Options of `boardRows`.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function open(options) {
    return FakePartDocuments.open({
        'made/part.json': JSON.stringify(boardRows(options))
    })
}

/**
 * Reads the corners of the only drilled pad from the drawing of a board.
 * @param {object} documentModel Loaded board.
 * @param {'top' | 'bottom'} side Shown side.
 * @returns {number[][]}
 */
function drawnCorners(documentModel, side) {
    const markup = String(PcbViewRenderer.render(documentModel, side))
    const list = / class="pcb-via pcb-via--polygon" points="([^"]*)"/u.exec(
        markup
    )
    return (list?.[1] || '')
        .split(' ')
        .map((corner) => corner.split(',').map(Number))
}

/** Every kind of rows, with placements of the part. */
const CASES = ['foreign', 'earlier', 'current'].flatMap((kind) =>
    ['top', 'bottom'].flatMap((side) =>
        [0, 30, 90].map((rotation) => ({ kind, side, rotation }))
    )
)

test('clicks and drawings meet the copper of drilled pads with an outline', async () => {
    for (const options of CASES) {
        const [{ documentModel }] = await open(options)
        const name = JSON.stringify(options)
        const { kind, side, rotation } = options
        const isForeign = kind === 'foreign'
        const [mirrorX, mirrorY] =
            side === 'top' ? [1, 1] : isForeign ? [-1, 1] : [1, -1]
        const placed = ([x, y]) => {
            const [east, north] = turned([mirrorX * x, mirrorY * y], rotation)
            return {
                x: PART.x + east,
                y: isForeign ? PART.y + north : PART.y - north
            }
        }
        const meets = ([x, y]) =>
            EcadRendererService.hitTestPcb(
                documentModel,
                placed([PAD[0] + x, PAD[1] + y]),
                { side }
            ).some(({ kind: hit }) => hit === 'via')

        // Both arms of the L, and the notch between them.
        assert.equal(meets([2.6, -0.5]), true, name)
        assert.equal(meets([0, 1.7]), true, name)
        assert.equal(meets([2.4, 1.4]), false, name)

        // The drawing counts down. That of other programs is turned over about
        // the middle of the board, at 45.
        const corners = drawnCorners(documentModel, side)
        const expected = OUTLINE.map(([x, y]) => {
            const corner = placed([PAD[0] + x, PAD[1] + y])
            return [corner.x, isForeign ? 90 - corner.y : corner.y]
        })
        assert.equal(corners.length, expected.length, name)
        for (const [index, [x, y]] of expected.entries()) {
            const distance = Math.hypot(
                corners[index][0] - x,
                corners[index][1] - y
            )
            assert.ok(distance < 0.002, name + ' ' + corners.join(' '))
        }
    }
})

test('KiCad footprints get the outline of a drilled pad at its hole', async () => {
    for (const options of CASES) {
        const result = await FakePartDocuments.export(
            'kicad',
            await open(options)
        )
        const [pad, ...others] = SExpressionTree.children(
            result.tree('kicad/LAND.kicad_mod'),
            'pad'
        )
        const field = (name) => SExpressionTree.child(pad, name).slice(1)
        const [drawing] = SExpressionTree.children(
            SExpressionTree.child(pad, 'primitives'),
            'gr_poly'
        )
        const corners = SExpressionTree.children(
            SExpressionTree.child(drawing, 'pts'),
            'xy'
        ).map(([, x, y]) => [round(x), round(y)])
        const name = JSON.stringify(options)

        assert.deepEqual(others, [], name)
        // KiCad counts y down. The slot lies along the footprint again.
        assert.deepEqual(field('at'), [PAD[0], -PAD[1], 0], name)
        assert.deepEqual(field('drill'), ['oval', 1.6, 0.6], name)
        assert.deepEqual(
            corners,
            OUTLINE.map(([x, y]) => [x, 0 - y]),
            name
        )
    }
})

test('Altium footprints get the outline of a drilled pad at its place', async () => {
    for (const options of CASES) {
        const result = await FakePartDocuments.export(
            'altium',
            await open(options)
        )
        const { pads, regions } = AltiumLibraryProbe.footprint(
            result.bytes('altium/LAND.PcbLib')
        )
        const [pad] = pads
        const millimeters = (mil) => round(mil * 0.0254)

        assert.deepEqual(
            {
                count: pads.length,
                x: millimeters(pad.x),
                y: millimeters(pad.y),
                slot: millimeters(pad.holeLength),
                // A slot looks the same after half a turn.
                angle: (pad.rotation + pad.holeRotation) % 180
            },
            { count: 1, x: PAD[0], y: PAD[1], slot: 1.6, angle: 0 },
            JSON.stringify(options)
        )
        assert.deepEqual(
            regions.map(({ layer }) => layer),
            [1, 32]
        )
        for (const { points } of regions) {
            assert.deepEqual(
                points
                    .map(({ x, y }) => [
                        round(millimeters(x) - PAD[0]),
                        round(millimeters(y) - PAD[1])
                    ])
                    .sort(),
                [...OUTLINE].sort(),
                JSON.stringify(options)
            )
        }
    }
})
