import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const MM_PER_METER = 1000

/**
 * Writes an invented KiCad board with four layers, one turned part on either
 * side, and one track on the top, on an inner layer, and on the bottom.
 * @returns {object} Document model.
 */
function madeKicadBoard() {
    const part = (name, side, x, turn) =>
        ` (footprint "Fixture:Pad" (layer "${side}.Cu") (at ${x} 5 ${turn})` +
        ` (property "Reference" "${name}" (at 0 -4) (layer "${side}.SilkS"))` +
        ` (pad "1" smd rect (at 0 0 ${turn}) (size 4 1) (layers "${side}.Cu")))`
    const track = (layer, y) =>
        ` (segment (start 5 ${y}) (end 35 ${y}) (width 0.4)` +
        ` (layer "${layer}") (net 0))`
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (1 "In1.Cu" signal)' +
        ' (2 "In2.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 40 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        part('U1', 'F', 10, 30) +
        part('U2', 'B', 30, 30) +
        track('F.Cu', 12) +
        track('In1.Cu', 14) +
        track('B.Cu', 16) +
        ')'

    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Exports a board as GLB and measures its copper as another program sees it.
 * @param {object} documentModel Document model.
 * @returns {Promise<{ side: string, x: number, y: number, lean: number | null }[]>} Copper bodies with their side, their center in millimeters from the top left of the board, and the sense in which pads lean as seen from the top.
 */
async function exportedCopper(documentModel) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({ format: 'glb', documentModel })
    const { scene } = await new GLTFLoader().parseAsync(
        new Uint8Array(bytes).buffer,
        ''
    )
    const copper = []
    scene.updateMatrixWorld(true)
    const board = new THREE.Box3().setFromObject(scene.getObjectByName('board'))
    scene.traverse((part) => {
        if (!part.isMesh || !/^(copper|pad)-/u.test(part.name)) return
        const positions = part.geometry.attributes.position
        const points = Array.from({ length: positions.count }, (_, index) =>
            new THREE.Vector3()
                .fromBufferAttribute(positions, index)
                .applyMatrix4(part.matrixWorld)
        )
        const center = new THREE.Box3()
            .setFromPoints(points)
            .getCenter(new THREE.Vector3())
        // glTF has its height on y and the south of the board on z.
        const lean = points.reduce(
            (sum, { x, z }) => sum + (x - center.x) * (z - center.z),
            0
        )
        copper.push({
            side: center.y > 0 ? 'top' : 'bottom',
            x: Math.round((center.x - board.min.x) * MM_PER_METER),
            y: Math.round((center.z - board.min.z) * MM_PER_METER),
            lean: part.name.startsWith('pad-') ? Math.sign(lean) : null
        })
    })
    return copper
}

test('exported KiCad boards have copper on its side and at its angle', async () => {
    // KiCad 10 gives both pads the same outline as seen from the top. They rise
    // to the right, where `y` counts down.
    assert.deepEqual(
        (await exportedCopper(madeKicadBoard())).sort(
            (a, b) => a.y - b.y || a.x - b.x
        ),
        [
            { side: 'top', x: 10, y: 5, lean: -1 },
            { side: 'bottom', x: 30, y: 5, lean: -1 },
            { side: 'top', x: 20, y: 12, lean: null },
            { side: 'bottom', x: 20, y: 16, lean: null }
        ]
    )
})

test('scenes of Altium boards state pad angles in board axes on both sides', () => {
    const scene = EcadScene3dService.build({
        sourceFormat: 'altium',
        kind: 'pcb',
        fileName: 'neutral.PcbDoc',
        pcb: {
            boardOutline: {
                minX: 0,
                minY: 0,
                widthMil: 1000,
                heightMil: 500,
                segments: []
            },
            primitiveLayers: [],
            components: [],
            pads: [
                { x: 100, y: 100, layerId: 1, rotation: 30 },
                { x: 200, y: 100, layerId: 32, rotation: 30 }
            ],
            tracks: [],
            arcs: [],
            fills: [],
            vias: [],
            polygons: [],
            texts: []
        }
    })

    assert.deepEqual(
        scene.detail.pads.map((pad) => pad.rotation),
        [30, 30]
    )
})
