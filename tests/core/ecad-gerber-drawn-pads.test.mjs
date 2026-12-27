import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
    PcbScene3dBoardShapeFactory,
    PcbScene3dCopperFactory
} from 'pcb-scene3d-viewer/scene3d'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers,
    sceneTriangles
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const BOARD_WIDTH = 40
const BOARD_HEIGHT = 30
const FREE_PLACE = [34, 6]

/** Points of the drawn pads in millimeters as the files count them, and whether copper is there. */
const PADS = [
    ['long pad beside its hole', [6.75, 25], true],
    ['long pad above its hole', [6, 25.75], true],
    ['end of the long pad', [3.7, 25], true],
    ['hole of the long pad', [6.2, 25.2], false],
    ['behind the long pad', [3.3, 25], false],
    ['ring along the slot', [14, 24.25], true],
    ['ring at the end of the slot', [11.9, 25], true],
    ['start of the slot', [13, 25], false],
    ['end of the slot', [15.2, 25.2], false],
    ['ring around the hole at the end', [19.75, 25], true],
    ['pad beside the hole at the end', [22.5, 25.5], true],
    ['hole at the end', [20.5, 24.8], false],
    ['slanted pad beside its hole', [6.1, 18.1], true],
    ['slanted pad above its hole', [5, 18], true],
    ['hole of the slanted pad', [5.6, 17.4], false],
    ['beside the slanted pad', [4.5, 18.5], false],
    ['slanted ring along the slot', [13, 17], true],
    ['slanted ring at the end of the slot', [14.4, 19.4], true],
    ['slanted slot', [13.2, 18.2], false],
    ['pad between two holes', [9, 10], true],
    ['ring of the first hole', [6, 9.25], true],
    ['first hole', [6.2, 10], false],
    ['second hole', [12, 10.2], false],
    ['bend outside of its hole', [23.45, 19.6], true],
    ['bend inside of its hole', [22.55, 18.4], true],
    ['start of the bend', [25, 14.3], true],
    ['hole of the bend', [23.1, 18.9], false]
]

/** Points of the track that ends in a flashed pad. */
const TRACK = [
    ['track', [34, 20], true],
    ['hole at the end of the track', [30.2, 20], false],
    ['hole beside the end of the track', [30, 20.3], false]
]

/**
 * Opens the board with drawn pads like the app.
 * @returns {Promise<object>} Opened document.
 */
const openDrawn = async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.drawn()
    )
    return documentModel
}

/**
 * Lists the places where copper is missing or in excess.
 * @param {Array<[string, number[], boolean]>} places Names, points, and whether copper is there.
 * @param {(point: number[]) => boolean} isCopper Tells whether copper is at a point.
 * @returns {string[]} Names.
 */
const wrongPlaces = (places, isCopper) =>
    places
        .filter(([, point, expected]) => isCopper(point) !== expected)
        .map(([name]) => name)

// The 3D view builds bare copper and copper below the solder mask in different ways.
for (const [surface, builder] of [
    ['bare', 'buildGroup'],
    ['covered', 'buildMaskCoveredGroup']
]) {
    test(`Pads that a Gerber file draws have ${surface} copper around their holes in 3D`, async () => {
        const { detail } = EcadScene3dService.build(await openDrawn())
        const copper = sceneTriangles(
            PcbScene3dCopperFactory[builder](
                THREE,
                detail,
                10,
                -10,
                (x, y) => ({ x, y }),
                { drillDetail: detail, unionCoveredLayerPrimitives: true }
            ),
            1
        )

        for (const [side, places] of [
            [1, [...PADS, ...TRACK]],
            [-1, PADS]
        ]) {
            const layer = copper.filter(([[, , height]]) => height * side > 0)
            // The scene counts y down from the top edge of the board.
            const isCopper = ([x, y]) =>
                layer.some((triangle) =>
                    covers(triangle, [
                        x / MM_PER_MIL,
                        (BOARD_HEIGHT - y) / MM_PER_MIL
                    ])
                )
            assert.deepEqual(wrongPlaces(places, isCopper), [], `side ${side}`)
        }
    })
}

test('Holes and slots of drawn pads have walls of copper in 3D', async () => {
    const { board, detail } = EcadScene3dService.build(await openDrawn())
    const geometry = PcbScene3dBoardShapeFactory.buildGeometry(
        THREE,
        board,
        detail,
        (x, y) => ({ x: x - board.centerX, y: y - board.centerY })
    )
    const position = geometry.getAttribute('position')
    const pointsOf = (material) =>
        geometry.groups
            .filter(({ materialIndex }) => materialIndex === material)
            .flatMap(({ start, count }) =>
                Array.from({ length: count }, (_, index) => [
                    BOARD_WIDTH / 2 + position.getX(start + index) * MM_PER_MIL,
                    BOARD_HEIGHT / 2 - position.getY(start + index) * MM_PER_MIL
                ])
            )

    // Only the edge of the board shows its material.
    const isInside = ([x, y]) =>
        Math.min(x, y, BOARD_WIDTH - x, BOARD_HEIGHT - y) > 0.1
    assert.ok(pointsOf(1).length > 0)
    assert.deepEqual(pointsOf(1).filter(isInside), [])
    for (const [name, [x, y]] of [
        ['round hole', [6.5, 25]],
        ['long side of the slot', [13, 24.5]],
        ['end of the slot', [15.5, 25]],
        ['end of the slanted slot', [13.8536, 18.8536]]
    ]) {
        const isHere = ([toX, toY]) => Math.hypot(toX - x, toY - y) < 0.05
        assert.ok(pointsOf(2).some(isHere), name)
    }
})

for (const format of ['glb', 'wrl', 'step']) {
    test(`Exported ${format} boards have copper around the holes of drawn pads`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: await openDrawn(),
            sessionAssets: [],
            includeModels: false,
            renderFallbackBodies: false
        })
        const triangles = await ASSEMBLY_READERS[format](new Uint8Array(bytes))

        for (const [side, places] of [
            [1, [...PADS, ...TRACK]],
            [-1, PADS]
        ]) {
            const heightAt = ([x, y]) => {
                const point = [x - BOARD_WIDTH / 2, BOARD_HEIGHT / 2 - y]
                const heights = triangles
                    .filter((triangle) =>
                        covers(
                            triangle.map(([east, , south]) => [east, south]),
                            point
                        )
                    )
                    .flat()
                    .map(([, height]) => height * side)
                return Math.max(...heights)
            }
            const board = heightAt(FREE_PLACE)
            assert.ok(board > 0)
            assert.deepEqual(
                wrongPlaces(places, (point) => heightAt(point) > board + 0.001),
                [],
                `side ${side}`
            )
        }
    })
}
