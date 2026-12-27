import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakePouredBoards } from '../helpers/FakePouredBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/** Height of the faces of the board in millimeters. The copper lies on them. */
const FACE = 0.8

/**
 * Checks whether something lies at a place of the board, seen from above.
 * @param {number[][][]} triangles Triangles of an exported file.
 * @param {number[]} place Place in millimeters from the lower left corner.
 * @returns {boolean}
 */
function isFilled(triangles, [x, y]) {
    const [width, height] = FakePouredBoards.SIZE
    const point = [x - width / 2, height / 2 - y]
    return triangles.some((triangle) =>
        covers(
            triangle.map(([a, , b]) => [a, b]),
            point
        )
    )
}

for (const format of ['KiCad', 'Altium', 'CircuitJSON', 'Gerber']) {
    test(`Exported ${format} boards leave holes in copper areas and at tracks open`, async () => {
        const [{ documentModel }] = await FakeViewerPage.open(
            FakePouredBoards.files(format)
        )
        const service = new PcbAssemblyExportService({
            boardTextureRenderer: null
        })

        for (const [type, read] of Object.entries(ASSEMBLY_READERS)) {
            const { bytes } = await service.export({
                format: type,
                documentModel,
                includeModels: false,
                renderFallbackBodies: false
            })
            const triangles = await read(new Uint8Array(bytes))
            const names = (places) => places.map(([name]) => name)
            // Neither copper nor the board nor the plating closes a hole.
            const closed = FakePouredBoards.HOLES.filter(([, place]) =>
                isFilled(triangles, place)
            )
            assert.deepEqual(names(closed), [], type + ' holes')

            for (const [index, sign] of [1, -1].entries()) {
                const copper = triangles.filter((triangle) =>
                    triangle.every(([, y]) => y * sign > FACE + 0.01)
                )
                const wrong = FakePouredBoards.COPPER.filter(
                    ([, place, ...expected]) =>
                        isFilled(copper, place) !== expected[index]
                )
                assert.deepEqual(names(wrong), [], type + ' side ' + index)
            }
        }
    })
}

test('STEP files of small boards with copper areas hold solids', async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakePouredBoards.files('KiCad')
    )
    const { bytes, meshCount } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({ format: 'step', documentModel, renderFallbackBodies: false })
    const text = new TextDecoder().decode(bytes)

    assert.ok(meshCount > 5)
    assert.equal(text.split('MANIFOLD_SOLID_BREP(').length - 1, meshCount)
    // Each hole is an inner edge of the faces that it opens.
    assert.match(text, /FACE_BOUND\(/)
})
