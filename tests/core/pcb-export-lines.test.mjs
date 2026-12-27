import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'

/** Height of the faces of the board in millimeters. Copper and silkscreen lie on them. */
const FACE = 0.8

/** Center of the board in the coordinates of its file. */
const CENTER = [120, 95]

/**
 * KiCad 10 board of 40 x 30 mm: a frame with round corners on the silkscreen, a
 * line of four tracks on the top, stated in no order and direction, a ring of
 * three tracks on the bottom, and a track that meets nothing.
 */
const BOARD = `(kicad_pcb (version 20260206) (generator "pcbnew")
 (general (thickness 1.6))
 (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (5 "F.SilkS" user) (25 "Edge.Cuts" user))
 (net 0 "") (net 1 "Made")
 (gr_rect (start 100 80) (end 140 110) (stroke (width 0.05) (type solid)) (fill no) (layer "Edge.Cuts"))
 (gr_rect (start 104 84) (end 124 94) (radius 3) (stroke (width 0.4) (type solid)) (fill no) (layer "F.SilkS"))
 (segment (start 114 100) (end 122 100) (width 0.5) (layer "F.Cu") (net 1))
 (segment (start 134 106) (end 128 106) (width 0.5) (layer "F.Cu") (net 1))
 (segment (start 114 100) (end 106 106) (width 0.5) (layer "F.Cu") (net 1))
 (segment (start 128 106) (end 122 100) (width 0.5) (layer "F.Cu") (net 1))
 (segment (start 110 90) (end 130 90) (width 0.5) (layer "B.Cu") (net 1))
 (segment (start 120 105) (end 110 90) (width 0.5) (layer "B.Cu") (net 1))
 (segment (start 130 90) (end 120 105) (width 0.5) (layer "B.Cu") (net 1))
 (segment (start 130 84) (end 136 84) (width 0.5) (layer "F.Cu") (net 1)))`

/** Places in the coordinates of the file, and whether a line covers them. */
const PLACES = [
    ['top', 'side of the frame', [114, 84.15], true],
    ['top', 'round corner of the frame', [104.88, 84.88], true],
    ['top', 'outside of the round corner', [104.4, 84.4], false],
    ['top', 'inside of the frame', [114, 89], false],
    ['top', 'middle of a track', [118, 100.2], true],
    ['top', 'meeting point of two tracks', [122, 100], true],
    ['top', 'beside a slanted track', [125, 102.6], false],
    ['top', 'round end of the line', [134.2, 106], true],
    ['top', 'behind the end of the line', [134.3, 106], false],
    ['top', 'single track', [133, 84], true],
    ['bottom', 'ring', [120, 90.2], true],
    ['bottom', 'corner of the ring', [110, 90], true],
    ['bottom', 'inside of the ring', [120, 95], false],
    ['bottom', 'below the frame', [114, 84.15], false]
]

/**
 * Exports the board without bodies of parts.
 * @param {string} format File format.
 * @returns {Promise<Uint8Array>} File.
 */
async function exportBoard(format) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format,
        documentModel: await EcadParserService.parseArrayBuffer(
            'lines.kicad_pcb',
            new TextEncoder().encode(BOARD).buffer
        ),
        includeModels: false,
        renderFallbackBodies: false
    })
    return new Uint8Array(bytes)
}

test('an exported board holds each line as one body', async () => {
    const { nodes } = JSON.parse(
        new TextDecoder().decode(await exportBoard('gltf'))
    )
    const count = (kind) =>
        nodes.filter(({ name }) => name?.startsWith(kind)).length

    assert.deepEqual(
        [
            'silkscreen-top-track-',
            'copper-top-track-',
            'copper-bottom-track-'
        ].map(count),
        [1, 2, 1]
    )
})

test('exported GLTF files hold equal corners of a body once', async () => {
    const { meshes, accessors } = JSON.parse(
        new TextDecoder().decode(await exportBoard('gltf'))
    )
    const parts = meshes.flatMap(({ primitives }) => primitives)
    const sum = (accessorOf) =>
        parts.reduce((all, part) => all + accessors[accessorOf(part)].count, 0)
    const corners = sum(({ attributes }) => attributes.POSITION)
    const triangles = sum(({ indices }) => indices) / 3

    // Triangles that share nothing have three corners each.
    assert.ok(corners < triangles * 2, `${corners} for ${triangles}`)
})

for (const format of Object.keys(ASSEMBLY_READERS)) {
    test(`lines of an exported ${format} file lie where the board has them`, async () => {
        const triangles = await ASSEMBLY_READERS[format](
            await exportBoard(format)
        )
        // Files have their height on the second axis and count from the middle of the board.
        const faces = { top: 1, bottom: -1 }
        const isCovered = (side, place) =>
            triangles.some(
                (corners) =>
                    corners.every(
                        ([, height]) => height * faces[side] > FACE + 0.01
                    ) &&
                    covers(
                        corners.map(([x, , y]) => [
                            CENTER[0] + x,
                            CENTER[1] + y
                        ]),
                        place
                    )
            )

        assert.deepEqual(
            PLACES.map(([side, name, place]) => [name, isCovered(side, place)]),
            PLACES.map(([, name, , expected]) => [name, expected])
        )
    })
}
