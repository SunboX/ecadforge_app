import assert from 'node:assert/strict'
import test from 'node:test'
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

/** Points in millimeters as the files count them, and whether copper is there. */
const COPPER = [
    ['area', [7.5, 13], true],
    ['circle in the area', [5, 11], false],
    ['edge of the circle in the area', [6.4, 11], false],
    ['pad in the second circle', [10, 11], true],
    ['ring around this pad', [11.1, 11], false],
    ['line through the area', [10, 6], false],
    ['above this line', [10, 6.7], true],
    ['rectangle in the area', [14.5, 11], false],
    ['circle in the pad', [24, 5], false],
    ['rest of the pad', [25.4, 5], true],
    ['track', [26, 12], true],
    ['gap of the track', [30, 12], false],
    ['track behind the gap', [34, 12], true],
    ['board', [36, 6], false]
]

/** Points on the silkscreen, and whether it is printed there. */
const SILKSCREEN = [
    ['round dot', [4, 18], true],
    ['beside the round dot', [4.45, 18.45], false],
    ['corner of the square dot', [8.45, 18.45], true],
    ['end of the oval dot', [12.9, 18], true],
    ['above the end of the oval dot', [12.9, 18.45], false],
    ['line', [6, 28], true],
    ['gap of the line', [10, 28], false],
    ['line behind the gap', [14, 28], true],
    ['white field', [30, 26], true],
    ['line cut out of the field', [30, 24], false]
]

/**
 * Opens the board with cleared shapes like the app.
 * @returns {Promise<object>} Opened document.
 */
const openCleared = async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.cleared()
    )
    return documentModel
}

/**
 * Tells whether a ring holds a point.
 * @param {number[][]} ring Corners.
 * @param {number[]} point Point.
 * @returns {boolean}
 */
const inRing = (ring, [x, y]) =>
    ring.reduce((inside, [ax, ay], index) => {
        const [bx, by] = ring[(index + 1) % ring.length]
        const crosses =
            ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)
        return crosses ? !inside : inside
    }, false)

/**
 * Tells whether an area of a scene holds a point outside of its holes.
 * @param {{ points: object[], holes?: object[] }} area Area.
 * @param {number[]} point Point in mil.
 * @returns {boolean}
 */
const inArea = ({ points, holes = [] }, point) => {
    const [outline, ...openings] = [points, ...holes].map((ring) =>
        ring.map(({ x, y }) => [x, y])
    )
    return (
        inRing(outline, point) &&
        !openings.some((opening) => inRing(opening, point))
    )
}

/**
 * Tells whether a straight stroke with round ends holds a point.
 * @param {{ x1: number, y1: number, x2: number, y2: number, width: number }} stroke Stroke.
 * @param {number[]} point Point in mil.
 * @returns {boolean}
 */
const inStroke = ({ x1, y1, x2, y2, width }, [x, y]) => {
    const [dx, dy] = [x2 - x1, y2 - y1]
    const along = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)
    const part = Math.max(0, Math.min(1, along))
    return Math.hypot(x - x1 - part * dx, y - y1 - part * dy) <= width / 2
}

/**
 * Turns a point of the files into one of the scene, whose `y` counts down.
 * @param {number[]} point Point in millimeters.
 * @returns {number[]} Point in mil.
 */
const inScene = ([x, y]) => [x / MM_PER_MIL, (BOARD_HEIGHT - y) / MM_PER_MIL]

test('Clear shapes of a Gerber file cut copper of every kind in 3D', async () => {
    const { detail } = EcadScene3dService.build(await openCleared())
    // Round pads have no outline. Others state it around their middle.
    const inPad = ({ x, y, sizeTopX, outlineRegions }, [px, py]) =>
        outlineRegions
            ? outlineRegions.some(
                  ([outline, ...holes]) =>
                      inRing(outline, [px - x, py - y]) &&
                      !holes.some((hole) => inRing(hole, [px - x, py - y]))
              )
            : Math.hypot(px - x, py - y) <= sizeTopX / 2

    for (const [name, place, expected] of COPPER) {
        const point = inScene(place)
        const isCopper =
            detail.polygons.some((area) => inArea(area, point)) ||
            detail.tracks.some((track) => inStroke(track, point)) ||
            detail.pads.some((pad) => inPad(pad, point))
        assert.equal(isCopper, expected, name)
    }
})

test('Dots of the silkscreen appear in 3D, and clear shapes cut it', async () => {
    const { fills, tracks } = EcadScene3dService.build(await openCleared())
        .detail.silkscreen.top

    for (const [name, place, expected] of SILKSCREEN) {
        const point = inScene(place)
        const isPrinted =
            fills.some((area) => inArea(area, point)) ||
            tracks.some((track) => inStroke(track, point))
        assert.equal(isPrinted, expected, name)
    }
})

test('Exported Gerber boards hold the same gaps and dots', async () => {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'glb',
        documentModel: await openCleared(),
        sessionAssets: [],
        includeModels: false,
        renderFallbackBodies: false
    })
    const triangles = await ASSEMBLY_READERS.glb(new Uint8Array(bytes))
    const heightAt = ([x, y]) => {
        const point = [x - BOARD_WIDTH / 2, BOARD_HEIGHT / 2 - y]
        const heights = triangles
            .filter((triangle) =>
                covers(
                    triangle.map(([east, , south]) => [east, south]),
                    point
                )
            )
            .map((triangle) => triangle[0][1])
        return Math.max(...heights)
    }

    const board = heightAt([20, 20])
    for (const [name, place, expected] of [...COPPER, ...SILKSCREEN]) {
        // The cut-out line shows the covered track below the white field.
        if (name === 'line cut out of the field') continue
        assert.equal(heightAt(place) > board + 0.001, expected, name)
    }
    const covered = heightAt([30, 24])
    assert.ok(covered > board && covered < heightAt([30, 26]))
})
