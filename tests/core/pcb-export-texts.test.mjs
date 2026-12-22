import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const MM_PER_METER = 1000
const PICTURE = 'data:image/png;base64,AA=='

/**
 * Writes an invented KiCad board with a text on the silkscreen of either side
 * and one on the copper of the top. The letters are twice as wide as high.
 * @returns {object} Document model.
 */
function madeBoard() {
    const text = (value, x, y, layer, justify) =>
        ` (gr_text "${value}" (at ${x} ${y}) (layer "${layer}")` +
        ' (effects (font (size 2 4) (thickness 0.4))' +
        ` (justify ${justify})))`
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (36 "B.SilkS" user) (37 "F.SilkS" user) (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 40 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        text('HH', 5, 5, 'F.SilkS', 'left') +
        text('HH', 30, 10, 'B.SilkS', 'left mirror') +
        text('HH', 5, 15, 'F.Cu', 'left') +
        ')'

    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Exports the board as GLB and measures its texts as another program sees them.
 * @returns {Promise<Record<string, { count: number, side: string, left: number, right: number, high: number, low: number }>>} Bodies of each text and their span in millimeters from the top left of the board.
 */
async function exportedTexts() {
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
        const name = /^(\w+-\w+-text-\d+)-island-\d+$/u.exec(part.name)?.[1]
        if (!part.isMesh || !name) return
        const box = new THREE.Box3().setFromObject(part)
        const text = (texts[name] ||= { count: 0, box: new THREE.Box3() })
        text.count += 1
        text.box.union(box)
    })

    return Object.fromEntries(
        Object.entries(texts).map(([name, { count, box }]) => [
            name,
            {
                count,
                side: box.min.y > 0 ? 'top' : 'bottom',
                left: (box.min.x - board.min.x) * MM_PER_METER,
                right: (box.max.x - board.min.x) * MM_PER_METER,
                high: (box.min.z - board.min.z) * MM_PER_METER,
                low: (box.max.z - board.min.z) * MM_PER_METER
            }
        ])
    )
}

test('exported boards hold the letters of their texts', async () => {
    const texts = await exportedTexts()

    assert.deepEqual(
        Object.entries(texts).map(([name, { count, side }]) => [
            name,
            count,
            side
        ]),
        [
            ['copper-top-text-1', 2, 'top'],
            ['silkscreen-top-text-1', 2, 'top'],
            ['silkscreen-bottom-text-1', 2, 'bottom']
        ]
    )
    // Where KiCad 10 draws the two texts on the silkscreen.
    for (const [name, expected] of [
        ['silkscreen-top-text-1', [6.016, 12.892, 3.708, 6.101]],
        ['silkscreen-bottom-text-1', [22.108, 28.984, 8.708, 11.101]]
    ]) {
        const { left, right, high, low } = texts[name]
        for (const [index, value] of [left, right, high, low].entries()) {
            assert.ok(
                Math.abs(value - expected[index]) < 0.02,
                `${name}: ${value} instead of ${expected[index]}`
            )
        }
    }
})

test('exported boards with pictures have no second texts', async () => {
    const service = new PcbAssemblyExportService({
        boardTextureRenderer: {
            render: async () => ({ top: PICTURE, bottom: PICTURE })
        }
    })
    const documentModel = madeBoard()
    const glb = await service.export({ format: 'glb', documentModel })
    const wrl = await service.export({ format: 'wrl', documentModel })
    const decode = (bytes) => new TextDecoder('latin1').decode(bytes)

    assert.doesNotMatch(decode(glb.bytes), /-text-1/u)
    assert.match(decode(wrl.bytes), /silkscreen[-_]top[-_]text[-_]1/u)
})

test('drawings of KiCad boards show wide letters wide', () => {
    const svg = EcadRendererService.renderPcb(madeBoard(), { side: 'top' })
    const label = svg.split('aria-label="HH"')[1]
    const points = [
        ...label.split('</g>')[0].matchAll(/[ML] (-?[\d.]+) (-?[\d.]+)/gu)
    ].map(([, x, y]) => [Number(x), Number(y)])
    const size = (axis) =>
        Math.max(...points.map((point) => point[axis])) -
        Math.min(...points.map((point) => point[axis]))

    assert.ok(Math.abs(size(1) - 2) < 0.01, String(size(1)))
    assert.ok(size(0) > 6, String(size(0)))
})
