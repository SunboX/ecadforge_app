import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PcbScene3dCopperOutlineTextFactory } from 'pcb-scene3d-viewer/scene3d'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const MIL_PER_METER = 1000 / 0.0254
const TEXTS = [
    { TEXT: 'H', LAYER: 'TOP', X: '300mil', Y: '200mil' },
    {
        TEXT: 'I',
        LAYER: 'BOTTOM',
        X: '1500mil',
        Y: '700mil',
        MIRROR: 'TRUE',
        ROTATION: 90
    },
    { TEXT: 'O', LAYER: 'TOPOVERLAY', X: '900mil', Y: '500mil' }
]

/**
 * Opens an invented Altium board of 2000 by 1000 mil in the text format.
 * @returns {object} Document model.
 */
function madeBoard() {
    const record = (fields) =>
        Object.entries(fields)
            .map(([name, value]) => `|${name}=${value}`)
            .join('')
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
        ...TEXTS.map((text) =>
            record({
                RECORD: 'Text',
                HEIGHT: '100mil',
                WIDTH: '10mil',
                ...text
            })
        )
    ].join('\r\n')

    return EcadParserService.parseArrayBuffer(
        'made/texts.PcbDoc',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Lists the texts that a drawing shows as copper and as silkscreen.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {{ copper: string[], silkscreen: string[] }}
 */
function drawnTexts(side) {
    const markup = EcadRendererService.renderPcb(madeBoard(), { side })
    const texts = (group) =>
        [
            ...(
                markup.split(`<g class="${group}"`)[1]?.split('</g>')[0] || ''
            ).matchAll(/<path [^>]*><title>([^<]*)<\/title><\/path>/gu)
        ].map(([, text]) => text)

    return { copper: texts('pcb-copper-texts'), silkscreen: texts('pcb-texts') }
}

test('drawings of Altium boards show the texts on copper', () => {
    assert.deepEqual(drawnTexts('top'), { copper: ['H'], silkscreen: ['O'] })
    assert.deepEqual(drawnTexts('bottom'), { copper: ['I'], silkscreen: [] })
})

test('scenes of Altium boards hold the texts on copper', () => {
    const { detail } = EcadScene3dService.build(madeBoard())

    assert.deepEqual(
        detail.copperTexts.map(({ text, side, mirrored, rotation }) => ({
            text,
            side,
            mirrored,
            rotation
        })),
        [
            { text: 'H', side: 'top', mirrored: false, rotation: 0 },
            { text: 'I', side: 'bottom', mirrored: true, rotation: 90 }
        ]
    )
})

test('exported Altium boards hold the texts on copper', async () => {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({ format: 'glb', documentModel: madeBoard() })
    const { scene } = await new GLTFLoader().parseAsync(
        new Uint8Array(bytes).buffer,
        ''
    )
    scene.updateMatrixWorld(true)
    const board = new THREE.Box3().setFromObject(scene.getObjectByName('board'))
    const texts = {}
    scene.traverse((part) => {
        if (!part.isMesh || !part.name.startsWith('copper-')) return
        const box = new THREE.Box3().setFromObject(part)
        texts[part.name] = {
            isAbove: box.min.y > board.min.y + (board.max.y - board.min.y) / 2,
            left: (box.min.x - board.min.x) * MIL_PER_METER,
            right: (box.max.x - board.min.x) * MIL_PER_METER,
            low: (board.max.z - box.max.z) * MIL_PER_METER,
            high: (board.max.z - box.min.z) * MIL_PER_METER
        }
    })
    const [top, bottom] = [
        texts['copper-top-text-1'],
        texts['copper-bottom-text-2']
    ]

    assert.equal(Object.keys(texts).length, 2)
    // The letter stands on its place, the pen reaches 5 mil further.
    assert.equal(top.isAbove, true)
    assert.ok(Math.abs(top.low - 195) < 1, String(top.low))
    assert.ok(Math.abs(top.high - 305) < 1, String(top.high))
    assert.ok(Math.abs(top.left - 295) < 1, String(top.left))
    assert.ok(top.right < 400, String(top.right))
    // Mirrored and at 90 degrees it leads downwards with its head on the left.
    assert.equal(bottom.isAbove, false)
    assert.ok(Math.abs(bottom.left - 1395) < 1, String(bottom.left))
    assert.ok(Math.abs(bottom.right - 1505) < 1, String(bottom.right))
    assert.ok(bottom.low > 600, String(bottom.low))
    assert.ok(Math.abs(bottom.high - 705) < 1, String(bottom.high))
})

test('outline texts on copper have no color in transparent pixels', (t) => {
    const context = {
        measureText: (text) => ({ width: text.length * 20 }),
        scale() {},
        fillRect() {},
        fillText() {}
    }
    const before = globalThis.document
    globalThis.document = {
        createElement: () => ({ getContext: () => context })
    }
    t.after(() => {
        if (before === undefined) delete globalThis.document
        else globalThis.document = before
    })
    const scene = EcadScene3dService.build(madeBoard())
    scene.detail.copperTexts.forEach((text) => (text.fontType = 1))
    const materials = []
    PcbScene3dCopperOutlineTextFactory.buildGroup(THREE, scene).traverse(
        (part) => part.isMesh && materials.push(part.material)
    )

    assert.equal(materials.length, 2)
    for (const { map, alphaMap, color } of materials) {
        // Transparent pixels are black and would darken the edges of letters.
        assert.equal(map, null)
        assert.ok(alphaMap)
        assert.ok(color.g > color.r && color.g > color.b)
    }
})
