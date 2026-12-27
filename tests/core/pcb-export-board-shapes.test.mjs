import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dBoardShapeFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers,
    sceneTriangles
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const BOARD_WIDTH = 40
const BOARD_HEIGHT = 30

/** Height of the faces of an exported board in millimeters. The copper lies on them. */
const FACE = 0.8

/** Angles of pads and of the slots in them, and the angle at which the slots lie on the board. */
const SLOTS = [
    [0, 90, 90],
    [90, 0, 90],
    [270, 270, 180],
    [30, 45, 75]
]

/** Places of the board with loose edges in millimeters from the lower left corner, and whether the board is there. */
const LOOSE_PLACES = [
    ['middle', [18, 15], true],
    ['beside the square cutout', [7.8, 11], true],
    ['square cutout', [8.2, 11], false],
    ['start of the slot', [20.2, 18], false],
    ['before the slot', [19.8, 18], true],
    ['corner of the slot', [20.3, 16.3], true],
    ['slot', [26, 19.8], false],
    // Bends of the edge that are drawn as full circles would reach these places.
    ['within the first corner', [6, 6], true],
    ['within the second corner', [34, 6], true],
    ['within the third corner', [34, 24], true],
    ['within the fourth corner', [6, 24], true]
]

/** The same for the board with the window. */
const FRAME_PLACES = [
    ['lower bar', [20, 3.8], true],
    ['window', [20, 4.2], false],
    ['middle', [20, 15], false],
    ['left bar', [3.8, 15], true],
    ['corner of the window', [4.2, 25.8], false]
]

/** Places at the round corners of both boards, inside and outside of the bend. */
const CORNER_PLACES = [
    [5, 5, -1, -1],
    [35, 5, 1, -1],
    [35, 25, 1, 1],
    [5, 25, -1, 1]
].flatMap(([x, y, right, up]) => [
    [`corner at ${x} ${y}`, [x + right * 3.4, y + up * 3.4], true],
    [`outside of ${x} ${y}`, [x + right * 3.7, y + up * 3.7], false]
])

/**
 * Lists the triangles of a board in the 3D view and in the exported files, as
 * seen from above, in millimeters from the lower left corner.
 * @param {object} documentModel Opened board.
 * @returns {Promise<Array<[string, { low: number, high: number, corners: number[][] }[]]>>} Triangles by name, with the heights of their lowest and highest corners above the middle of the board.
 */
async function trianglesOf(documentModel) {
    const { board, detail } = EcadScene3dService.build(documentModel)
    const view = new THREE.Mesh(
        PcbScene3dBoardShapeFactory.buildGeometry(
            THREE,
            board,
            detail,
            (x, y) => ({ x: x - board.centerX, y: y - board.centerY })
        )
    )
    const service = new PcbAssemblyExportService({ boardTextureRenderer: null })
    const exported = Object.entries(ASSEMBLY_READERS).map(
        async ([format, read]) => {
            const { bytes } = await service.export({
                format,
                documentModel,
                includeModels: false,
                renderFallbackBodies: false
            })
            const triangles = await read(new Uint8Array(bytes))
            // Files have their height on the second axis.
            return [
                format,
                triangles.map((corners) =>
                    corners.map(([x, z, y]) => [x, y, z])
                )
            ]
        }
    )

    // Both count y down from the middle of the board.
    return [
        ['3D view', sceneTriangles(view, MM_PER_MIL)],
        ...(await Promise.all(exported))
    ].map(([name, triangles]) => [
        name,
        triangles.map((corners) => ({
            low: Math.min(...corners.map(([, , z]) => z)),
            high: Math.max(...corners.map(([, , z]) => z)),
            corners: corners.map(([x, y]) => [
                BOARD_WIDTH / 2 + x,
                BOARD_HEIGHT / 2 - y
            ])
        }))
    ])
}

/**
 * Lists the places where something is missing or in excess.
 * @param {{ corners: number[][] }[]} triangles Triangles from above.
 * @param {Array<[string, number[], boolean]>} places Names, points, and whether something is there.
 * @returns {string[]} Names.
 */
function wrongPlaces(triangles, places) {
    return places
        .filter(
            ([, point, expected]) =>
                triangles.some(({ corners }) => covers(corners, point)) !==
                expected
        )
        .map(([name]) => name)
}

for (const [name, isFrame, places] of [
    ['cutouts', false, LOOSE_PLACES],
    ['a window', true, FRAME_PLACES]
]) {
    test(`Gerber boards with ${name} have both faces when their edges are drawn in loose strokes`, async () => {
        const [{ documentModel }] = await FakeViewerPage.open(
            FakeGerberPackage.loose(isFrame)
        )

        for (const [where, triangles] of await trianglesOf(documentModel)) {
            for (const [side, face] of [
                ['top', triangles.filter(({ low }) => low > 0)],
                ['bottom', triangles.filter(({ high }) => high < 0)]
            ]) {
                assert.deepEqual(
                    wrongPlaces(face, [...places, ...CORNER_PLACES]),
                    [],
                    `${where}, ${side}`
                )
            }
        }
    })
}

test('Slots in turned pads of Altium boards lie along the turned pads', async () => {
    const mil = (length) => length / MM_PER_MIL
    const places = SLOTS.map((angles, index) => [6 + 9 * index, angles])
    const parts = [
        ['top', 8],
        ['bottom', 22]
    ]
    const bytes = createNativePcbBuffer(
        parts.map(([side, y]) => ({
            designator: side === 'top' ? 'J1' : 'J2',
            footprint: 'PIN',
            side,
            pads: places.map(([x, [rotation, slotRotation]], index) => ({
                name: String(index + 1),
                x: mil(x),
                y: mil(y),
                // Copper on all layers.
                layer: 74,
                sizes: Array(3).fill([mil(5), mil(3)]),
                hole: mil(1),
                slot: { length: mil(3), rotation: slotRotation },
                isRound: true,
                rotation
            }))
        })),
        {
            outline: [
                [0, 0],
                [BOARD_WIDTH, 0],
                [BOARD_WIDTH, BOARD_HEIGHT],
                [0, BOARD_HEIGHT]
            ].map(([x, y]) => ({ x: mil(x), y: mil(y) }))
        }
    )
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/board.PcbDoc': new Uint8Array(bytes)
    })
    // Places 1.2 mm from the middle of each pad, along the slot and across it.
    const expected = parts.flatMap(([side, y]) =>
        places.flatMap(([x, [, , angle]], index) =>
            [0, 90, 180, 270].map((turn) => {
                const way = ((angle + turn) * Math.PI) / 180
                return [
                    `${side} pad ${index + 1} at ${turn}`,
                    [x + Math.cos(way) * 1.2, y + Math.sin(way) * 1.2],
                    turn % 180 !== 0
                ]
            })
        )
    )

    for (const [where, triangles] of await trianglesOf(documentModel)) {
        assert.deepEqual(wrongPlaces(triangles, expected), [], where)
        if (where === '3D view') continue
        // Files hold the copper as well, on both faces.
        for (const [side, copper] of [
            ['top', triangles.filter(({ low }) => low > FACE + 0.01)],
            ['bottom', triangles.filter(({ high }) => high < -FACE - 0.01)]
        ]) {
            assert.deepEqual(
                wrongPlaces(copper, expected),
                [],
                `${where}, copper on the ${side}`
            )
        }
    }
})
