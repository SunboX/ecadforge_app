import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const MIL_PER_METER = 1000 / 0.0254
/** Half the width of the pen in mil. */
const REACH = 5
const HEIGHT = 60
/** Steps of a sixth of the height that H takes: two letters, the last drawn. */
const WIDTH = ((6 + 4) / 6) * HEIGHT

/**
 * Opens an invented Altium board of 2000 by 1000 mil in the text format.
 * @param {Record<string, string | number>[]} texts Fields of the texts.
 * @returns {object} Document model.
 */
function madeBoard(texts) {
    const corners = [
        [0, 0],
        [2000, 0],
        [2000, 1000],
        [0, 1000]
    ].map(
        ([x, y], index) =>
            `|KIND${index}=0|VX${index}=${x}mil|VY${index}=${y}mil`
    )
    const source = [
        '|RECORD=Board' +
            '|LAYER1NAME=Top Layer|LAYER32NAME=Bottom Layer' +
            '|LAYER33NAME=Top Overlay|LAYER34NAME=Bottom Overlay' +
            corners.join(''),
        ...texts.map((text) =>
            Object.entries({
                RECORD: 'Text',
                TEXT: 'HH',
                HEIGHT: `${HEIGHT}mil`,
                WIDTH: `${2 * REACH}mil`,
                X: '700mil',
                Y: '400mil',
                ...text
            })
                .map(([name, value]) => `|${name}=${value}`)
                .join('')
        )
    ].join('\r\n')

    return EcadParserService.parseArrayBuffer(
        'made/strokes.PcbDoc',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Measures the letters of the only text of an exported board.
 * @param {Record<string, string | number>} text Fields of the text.
 * @returns {Promise<number[]>} Left, right, lower, and upper edge in mil.
 */
async function exportedEdges(text) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({ format: 'glb', documentModel: madeBoard([text]) })
    const { scene } = await new GLTFLoader().parseAsync(
        new Uint8Array(bytes).buffer,
        ''
    )
    scene.updateMatrixWorld(true)
    const board = new THREE.Box3().setFromObject(scene.getObjectByName('board'))
    const letters = new THREE.Box3()
    scene.traverse((part) => {
        if (part.isMesh && /^silkscreen-.*text/u.test(part.name)) {
            letters.expandByObject(part)
        }
    })

    return [
        letters.min.x - board.min.x,
        letters.max.x - board.min.x,
        board.max.z - letters.max.z,
        board.max.z - letters.min.z
    ].map((length) => Math.round(length * MIL_PER_METER))
}

test('stroke texts of exported Altium boards stand on their place', async () => {
    assert.deepEqual(await exportedEdges({ LAYER: 'TOPOVERLAY' }), [
        700 - REACH,
        700 + WIDTH + REACH,
        400 - REACH,
        400 + HEIGHT + REACH
    ])
})

test('stroke texts on the bottom of exported Altium boards run the other way', async () => {
    assert.deepEqual(
        await exportedEdges({ LAYER: 'BOTTOMOVERLAY', MIRROR: 'TRUE' }),
        [700 - WIDTH - REACH, 700 + REACH, 400 - REACH, 400 + HEIGHT + REACH]
    )
})

test('turned stroke texts of exported Altium boards turn around their place', async () => {
    assert.deepEqual(
        await exportedEdges({ LAYER: 'TOPOVERLAY', ROTATION: 90 }),
        [700 - HEIGHT - REACH, 700 + REACH, 400 - REACH, 400 + WIDTH + REACH]
    )
})
