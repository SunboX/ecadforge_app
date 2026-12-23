import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const MM_PER_MIL = 0.0254
const HEIGHT_TOLERANCE = 0.001

/**
 * Turns a point of a pad onto the board, with `y` to the north.
 * @param {{ x: number, y: number, angle?: number }} pad Place in millimeters from the middle of the board, and its angle.
 * @param {number[]} point Point in the axes of the unturned pad.
 * @returns {number[]}
 */
function onBoard({ x, y, angle = 0 }, [u, v]) {
    const turn = (angle * Math.PI) / 180
    return [
        x + u * Math.cos(turn) - v * Math.sin(turn),
        y + u * Math.sin(turn) + v * Math.cos(turn)
    ]
}

/**
 * Exports a board without its parts and collects the copper of both faces.
 * @param {object} documentModel Document model.
 * @param {string} format Export format.
 * @returns {Promise<{ top: number[][][], bottom: number[][][] }>} Flat triangles in millimeters from the middle of the board, with `y` to the north.
 */
async function exportedCopper(documentModel, format) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format,
        documentModel,
        sessionAssets: [],
        includeModels: false,
        renderFallbackBodies: false
    })
    const triangles = await ASSEMBLY_READERS[format](new Uint8Array(bytes))
    const heights = triangles.flat().map((point) => point[1])
    const levels = {
        top: heights.reduce((most, height) => Math.max(most, height)),
        bottom: heights.reduce((least, height) => Math.min(least, height))
    }
    const at = (level) =>
        triangles
            .filter((triangle) =>
                triangle.every(
                    (point) => Math.abs(point[1] - level) < HEIGHT_TOLERANCE
                )
            )
            .map((triangle) => triangle.map(([x, , south]) => [x, -south]))

    return { top: at(levels.top), bottom: at(levels.bottom) }
}

/**
 * Checks where the pads of an exported board have copper.
 * @param {object} documentModel Document model.
 * @param {{ name: string, sides: string[], x: number, y: number, angle?: number, copper: number[][], free: number[][] }[]} pads Pads with points on and beside their copper, in the axes of the unturned pad.
 * @returns {Promise<void>}
 */
async function assertCopper(documentModel, pads) {
    for (const format of Object.keys(ASSEMBLY_READERS)) {
        const copper = await exportedCopper(documentModel, format)
        for (const pad of pads) {
            for (const side of pad.sides) {
                const isCopper = (point) =>
                    copper[side].some((triangle) =>
                        covers(triangle, onBoard(pad, point))
                    )
                const label = [format, side, pad.name].join(' ')
                assert.deepEqual(
                    pad.copper.map(isCopper),
                    pad.copper.map(() => true),
                    label
                )
                assert.deepEqual(
                    pad.free.map(isCopper),
                    pad.free.map(() => false),
                    label
                )
            }
        }
    }
}

test('exported KiCad boards keep the round corners of their pads', async () => {
    const pads = [
        {
            name: 'smd roundrect',
            shape: '(size 4 2) (layers "F.Cu") (roundrect_rratio 0.25)',
            sides: ['top'],
            x: -12,
            y: 5,
            angle: 30,
            copper: [
                [1.95, 0],
                [0, -0.95],
                [1.8, 0.8],
                [-1.8, -0.8]
            ],
            free: [
                [1.93, 0.93],
                [-1.93, 0.93],
                [1.93, -0.93],
                [-1.93, -0.93]
            ]
        },
        {
            name: 'smd oval',
            shape: '(size 4 2) (layers "B.Cu")',
            sides: ['bottom'],
            x: -4,
            y: 5,
            copper: [
                [1.95, 0],
                [-1.95, 0],
                [0.9, 0.95]
            ],
            free: [
                [1.8, 0.8],
                [-1.8, -0.8]
            ]
        },
        {
            name: 'thru_hole circle',
            shape: '(size 2.6 2.6) (drill 1 (offset 0.5 0)) (layers "*.Cu")',
            sides: ['top', 'bottom'],
            x: 4,
            y: 5,
            angle: 90,
            copper: [
                [1.75, 0],
                [0.5, 1.25],
                [-0.65, 0]
            ],
            free: [
                [0, 0],
                [0.4, 0],
                [1.6, 1.1],
                [-0.6, -1.1]
            ]
        },
        {
            name: 'smd rect',
            shape: '(size 3 1) (layers "F.Cu")',
            sides: ['top'],
            x: 12,
            y: 5,
            copper: [
                [1.45, 0.45],
                [-1.45, -0.45]
            ],
            free: [[1.55, 0]]
        }
    ]
    // The middle of the board lies at 120, 110, and KiCad counts y down.
    const source = `(kicad_pcb (version 20240108) (general (thickness 1.6))
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
        (gr_rect (start 100 100) (end 140 120) (layer "Edge.Cuts"))
        ${pads
            .map(
                ({ name, shape, x, y, angle = 0 }, index) =>
                    `(footprint "Made:P" (layer "F.Cu") (at ${120 + x} ${110 - y} ${angle})
                        (property "Reference" "P${index}" (at 0 0) (layer "F.Fab"))
                        (pad "1" ${name} (at 0 0 ${angle}) ${shape}))`
            )
            .join('\n')})`

    await assertCopper(
        EcadParserService.parseArrayBuffer(
            'made.kicad_pcb',
            new TextEncoder().encode(source).buffer
        ),
        pads
    )
})

test('exported Altium boards keep the round ends of their pads', async () => {
    const pads = ['top', 'bottom'].map((side, index) => ({
        name: 'oval',
        side,
        sides: [side],
        x: (index * 400 - 200) * MM_PER_MIL,
        y: 0,
        angle: 30,
        copper: [
            [58, 0],
            [-58, 0],
            [0, 28]
        ].map((point) => point.map((value) => value * MM_PER_MIL)),
        free: [
            [55, 25],
            [-55, -25]
        ].map((point) => point.map((value) => value * MM_PER_MIL))
    }))

    await assertCopper(
        EcadParserService.parseArrayBuffer(
            'made.PcbDoc',
            createNativePcbBuffer(
                pads.map(({ side }, index) => ({
                    designator: 'U' + (index + 1),
                    footprint: 'MADE',
                    side,
                    pads: [
                        {
                            name: '1',
                            x: 300 + index * 400,
                            y: 300,
                            sizes: Array(3).fill([120, 60]),
                            isRound: true,
                            rotation: 30
                        }
                    ]
                })),
                {
                    outline: [
                        { x: 0, y: 0 },
                        { x: 1000, y: 0 },
                        { x: 1000, y: 600 },
                        { x: 0, y: 600 }
                    ]
                }
            )
        ),
        pads
    )
})
