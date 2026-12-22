import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

/**
 * Places the corners of an area evenly on a circle. Their places are no whole
 * numbers, as on real boards, so that no byte of the first corner is zero by
 * chance.
 * @param {number} count Number of corners.
 * @param {number} center Center on both axes in mil.
 * @returns {{ x: number, y: number }[]}
 */
function area(count, center) {
    return Array.from({ length: count }, (_, index) => {
        const angle = (2 * Math.PI * index) / count

        return {
            x: center + Math.SQRT1_2 + 200 * Math.cos(angle),
            y: center + Math.SQRT1_2 + 200 * Math.sin(angle)
        }
    })
}

/**
 * Opens a fake native board and counts the areas that its picture fills.
 * @param {{ x: number, y: number }[][]} regions Corners of the areas.
 * @returns {number}
 */
function drawnAreas(regions) {
    const documentModel = EcadParserService.parseArrayBuffer(
        'made/areas.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
            outline: [
                { x: 0, y: 0 },
                { x: 1800, y: 0 },
                { x: 1800, y: 1800 },
                { x: 0, y: 1800 }
            ],
            regions
        })
    )
    const markup = EcadRendererService.renderPcb(documentModel)

    return markup.match(/<path[^>]*pcb-region[^>]*>/gu)?.length || 0
}

test('Altium boards draw the areas behind a contour with 256 corners', () => {
    for (const count of [255, 256, 257, 512]) {
        assert.equal(
            drawnAreas([area(count, 300), area(4, 900), area(6, 1500)]),
            3,
            `${count} corners`
        )
    }
})
