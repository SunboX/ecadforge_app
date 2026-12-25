import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadGerberFabrication } from '../../src/core/ecad/EcadGerberFabrication.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254
const BOARD_WIDTH = 40
const BOARD_HEIGHT = 30

/**
 * Opens the board with open and covered copper like the app.
 * @param {{ [path: string]: string }} [files] Files of the board.
 * @returns {Promise<object>} Opened document.
 */
const openMasked = async (files = FakeGerberPackage.masked()) => {
    const [{ documentModel }] = await FakeViewerPage.open(files)
    return documentModel
}

/**
 * Names the place of a scene object as the files state it.
 * @param {{ x: number, y: number }} place Place in mil, with `y` counting down.
 * @returns {string} Place in millimeters.
 */
const placeOf = ({ x, y }) =>
    [x * MM_PER_MIL, BOARD_HEIGHT - y * MM_PER_MIL]
        .map((length) => Math.round(length * 100) / 100)
        .join(' ')

/**
 * Lists the values of scene objects by their place.
 * @param {object[]} rows Scene objects.
 * @param {(row: object) => unknown} value Value of an object, left out if undefined.
 * @returns {{ [place: string]: unknown }}
 */
const byPlace = (rows, value) =>
    Object.fromEntries(
        rows
            .map((row) => [placeOf(row), value(row)])
            .filter(([, shown]) => shown !== undefined)
    )

test('The mask files of a Gerber package tell which copper is bare in 3D', async () => {
    const { detail } = EcadScene3dService.build(await openMasked())
    // Pads of any form, with and without a hole. Holes without copper are none.
    const pads = detail.pads.filter(
        ({ isPlated, holeDiameter }) => isPlated || !holeDiameter
    )

    assert.deepEqual(
        byPlace(pads, (pad) => pad.hasTopSolderMaskOpening),
        {
            '6 6': true,
            '6 12': false,
            '14 6': true,
            '14 12': false,
            '22 12': true
        }
    )
    assert.deepEqual(
        byPlace(pads, (pad) => pad.hasBottomSolderMaskOpening),
        { '14 6': true, '14 12': false, '22 12': false }
    )
    assert.deepEqual(
        byPlace(detail.vias, (via) => [via.isTentingTop, via.isTentingBottom]),
        {
            '14 6': [false, false],
            '14 12': [true, true],
            '22 12': [false, true]
        }
    )
})

test('Every tool of an Excellon file has its own plating', async () => {
    const drills = EcadGerberFabrication.layers(await openMasked()).flatMap(
        (layer) => layer.drills
    )

    assert.deepEqual(
        [...new Set(drills.map((hole) => `${hole.diameter} ${hole.plated}`))],
        ['0.4 true', '1 true', '1.5 false']
    )
})

test('A half circle that a tool mills is bent in 3D', async () => {
    const { detail } = EcadScene3dService.build(await openMasked())
    const [start, middle, end] = [20, 24, 28]
    const cuts = detail.pads
        .filter(({ holeSlotLength }) => holeSlotLength > 0)
        .map(({ x, y, holeDiameter, holeSlotLength }) => ({
            x: x * MM_PER_MIL,
            y: BOARD_HEIGHT - y * MM_PER_MIL,
            width: holeDiameter * MM_PER_MIL,
            length: holeSlotLength * MM_PER_MIL
        }))
        .sort((left, right) => left.x - right.x)

    assert.ok(cuts.length > 8)
    for (const [index, { x, y, width, length }] of cuts.entries()) {
        const radius = Math.hypot(x - middle, y - 22)
        assert.ok(Math.abs(radius - 4) < 0.01, `cut ${index} is on the circle`)
        assert.ok(y < 22, `cut ${index} is on the lower half`)
        assert.ok(Math.abs(width - 1.5) < 0.001)

        const next = cuts[index + 1]
        const gap = next ? Math.hypot(next.x - x, next.y - y) : 0
        assert.ok(gap < length, `cut ${index} reaches the next one`)
    }
    assert.ok(cuts[0].x - start < 0.1)
    assert.ok(end - cuts.at(-1).x < 0.1)
})

test('A board without a drill file is exported without holes', async () => {
    const files = FakeGerberPackage.masked()
    delete files['made/board.drl']
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'glb',
        documentModel: await openMasked(files),
        sessionAssets: [],
        includeModels: false,
        renderFallbackBodies: false
    })
    const triangles = await ASSEMBLY_READERS.glb(new Uint8Array(bytes))
    const facesAt = ([x, y]) => {
        const point = [x - BOARD_WIDTH / 2, BOARD_HEIGHT / 2 - y]
        const heights = triangles
            .filter((triangle) =>
                covers(
                    triangle.map(([east, , south]) => [east, south]),
                    point
                )
            )
            .map(([[, height]]) => height.toFixed(3))
        return [...new Set(heights)].sort((left, right) => left - right)
    }

    const board = facesAt([30, 20])
    assert.equal(board.length, 2)
    // Pads of the top lie on the upper face, and those of the bottom below it.
    assert.deepEqual(facesAt([6, 6]).slice(0, 2), board)
    assert.deepEqual(facesAt([6, 12]).slice(0, 2), board)
    assert.deepEqual(facesAt([14, 6]).slice(1, 3), board)
})
