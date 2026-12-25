import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'
import { ASSEMBLY_READERS } from '../helpers/AssemblyExportTriangles.mjs'
import { FakeStepWorker } from '../helpers/FakeStepWorker.mjs'

const MIL_PER_MM = 1000 / 25.4
const BOARD_THICKNESS = 1

test.beforeEach(() => FakeStepWorker.install())

/**
 * Builds the scene of a board whose two parts share one model. Its file names
 * that model like every other board does.
 * @param {object} content Content of the model.
 * @returns {object} Scene description.
 */
function createScene(content) {
    const top = (BOARD_THICKNESS / 2) * MIL_PER_MM
    const parts = ['D1', 'D2'].map((designator, index) => ({
        designator,
        mountSide: 'top',
        rotationDeg: 0,
        positionMil: { x: index * 400 - 200, y: 0, z: top },
        coLocatedVariantGroupKey: 'stack:' + designator,
        externalModel: {
            origin: 'embedded',
            name: 'body.step',
            format: 'step',
            sourceStream: 'Models/0',
            ...content
        }
    }))
    return {
        sourceFormat: 'altium',
        board: {
            widthMil: 1000,
            heightMil: 500,
            thicknessMil: BOARD_THICKNESS * MIL_PER_MM,
            centerX: 0,
            centerY: 0,
            segments: []
        },
        components: parts.map(({ designator, externalModel }) => ({
            designator,
            pattern: 'Made:' + designator,
            externalModel
        })),
        staticBodyPlacements: parts.map((part) => ({
            ...part,
            externalModel: null,
            geometry: {
                kind: 'extruded-polygon',
                heightMil: 1,
                verticesMil: [
                    { x: -20, y: -20 },
                    { x: 20, y: -20 },
                    { x: 20, y: 20 },
                    { x: -20, y: 20 }
                ]
            }
        })),
        externalPlacements: parts,
        detail: {}
    }
}

/**
 * Builds the scene of a board that carries its model in the board file.
 * @param {number} height Height of the model in millimeters.
 * @returns {object} Scene description.
 */
function createBoard(height) {
    return createScene({ payloadText: FakeStepWorker.model(height) })
}

/**
 * Measures how high an exported file is.
 * @param {string} format Export format.
 * @param {Uint8Array} bytes Exported file.
 * @returns {Promise<number>} Height in whole millimeters.
 */
async function heightOf(format, bytes) {
    const triangles = await ASSEMBLY_READERS[format](bytes)
    const levels = triangles.flat().map((corner) => corner[1])
    return Math.round(Math.max(...levels) - Math.min(...levels))
}

for (const format of ['step', 'wrl', 'gltf', 'glb']) {
    test(`a ${format} export holds no models of the board exported before`, async () => {
        const service = new PcbAssemblyExportService({
            boardTextureRenderer: null
        })
        const heights = []
        for (const height of [1, 3, 1]) {
            const { bytes } = await service.export({
                format,
                sceneDescription: createBoard(height)
            })
            heights.push((await heightOf(format, bytes)) - BOARD_THICKNESS)
        }

        assert.deepEqual(heights, [1, 3, 1])
        // Two parts share each model, and the first board comes back.
        assert.deepEqual(FakeStepWorker.read, [1, 3])
    })
}

test('an export downloads a model once, and the next one asks again', async () => {
    const service = new PcbAssemblyExportService({
        boardTextureRenderer: null
    })
    const requests = []
    for (const height of [1, 3]) {
        const { bytes } = await service.export({
            format: 'glb',
            sceneDescription: createScene({
                resolvedUrl: 'https://models.invalid/body.step'
            }),
            allowNetworkModelFetch: true,
            modelFetch: async (url) => {
                requests.push(url)
                return new Response(FakeStepWorker.model(height))
            }
        })
        assert.equal((await heightOf('glb', bytes)) - BOARD_THICKNESS, height)
    }

    assert.deepEqual(requests, [
        'https://models.invalid/body.step',
        'https://models.invalid/body.step'
    ])
    assert.deepEqual(FakeStepWorker.read, [1, 3])
    assert.equal(FakeStepWorker.running, 0)
})

test('a single part holds no model of a part exported before', async () => {
    const service = new SelectedPartExportService()
    const heights = []
    for (const height of [1, 3, 1]) {
        const { archiveBytes } = await service.export({
            format: 'kicad',
            documentModel: {
                fileName: 'made.PcbDoc',
                pcb: {
                    components: [{ designator: 'D1', pattern: 'Made:D1' }],
                    pads: []
                }
            },
            selectedComponentKey: 'D1',
            sceneDescription: createBoard(height)
        })
        const [[, model]] = Object.entries(unzipSync(archiveBytes)).filter(
            ([path]) => path.endsWith('-stitched.step')
        )
        heights.push(await heightOf('step', model))
    }

    assert.deepEqual(heights, [1, 3, 1])
    assert.deepEqual(FakeStepWorker.read, [1, 3])
})
