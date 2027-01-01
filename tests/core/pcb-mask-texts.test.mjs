import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyGeometryBuilder } from 'pcb-scene3d-viewer/scene3d'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { copperOf } from '../helpers/ExportedCopperPlaces.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'

const MIL = 0.0254
const BOARD = { width: 40, height: 20 }
/** Number that native drawings without a part name as their owner. */
const NO_PART = 0xffff

/**
 * Writes a KiCad board of 40 by 20 mm with covered copper on both faces and
 * texts on its mask layers. The last one has letters that KiCad has stored.
 * @returns {ArrayBuffer}
 */
function kicadBoard() {
    const pour = (layer) =>
        `(zone (net 1) (net_name "A") (layer "${layer}") (hatch edge 0.5) (fill yes)
         (polygon (pts (xy 2 2) (xy 38 2) (xy 38 18) (xy 2 18)))
         (filled_polygon (layer "${layer}") (pts (xy 2 2) (xy 38 2) (xy 38 18) (xy 2 18))))`
    const font = '(font (size 6 6) (thickness 1))'
    const source = `(kicad_pcb (version 20240108) (generator "made")
(general (thickness 1.6))
(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
(net 0 "") (net 1 "A")
(gr_rect (start 0 0) (end 40 20) (stroke (width 0.05) (type solid)) (fill none) (layer "Edge.Cuts"))
${pour('F.Cu')}${pour('B.Cu')}
(gr_text "I" (at 8 10) (layer "F.Mask") (effects ${font}))
(gr_text "I" (at 30 10) (layer "B.Mask") (effects ${font} (justify mirror)))
(footprint "made:label" (layer "F.Cu") (at 20 10 90)
 (fp_text user "I" (at 0 0 90) (layer "F.Mask")
  (effects (font (face "Made Font") (size 6 6) (thickness 1)))
  (render_cache "I" 90 (polygon (pts (xy 17 8) (xy 23 8) (xy 23 12) (xy 17 12)))))))`
    return new TextEncoder().encode(source).buffer
}

/**
 * Writes an Altium board with covered copper on both faces and a text on its
 * upper mask layer. The other text stands on the copper as well.
 * @returns {ArrayBuffer}
 */
function altiumBoard() {
    const place = ([x, y]) => [x / MIL, (BOARD.height - y) / MIL]
    const fill = (layer, ...corners) =>
        FakeNativePcbDrawings.fill(
            { layer, owner: NO_PART },
            corners.map(place),
            0
        )
    const text = (fields, at, value) =>
        FakeNativePcbDrawings.text(
            { owner: NO_PART, height: 6 / MIL, ...fields },
            place(at),
            value
        )
    return createNativePcbBuffer(
        [
            {
                designator: 'H1',
                footprint: 'LABEL',
                pads: [{ name: '1', x: 100, y: 100 }]
            }
        ],
        {
            outline: [
                [0, 20],
                [40, 20],
                [40, 0],
                [0, 0]
            ]
                .map(place)
                .map(([x, y]) => ({ x, y })),
            records: {
                Fills6: [fill(1, [2, 2], [18, 18]), fill(32, [2, 2], [38, 18])],
                Texts6: [
                    text({ layer: 37 }, [8, 13], 'I'),
                    text({ layer: 37, font: 'Arial' }, [22, 13], 'MADE'),
                    text({ layer: 1, font: 'Arial' }, [22, 13], 'MADE'),
                    text({ layer: 1, font: 'Arial' }, [22, 6], 'OTHER')
                ]
            }
        }
    )
}

test('letters on the mask layers of KiCad boards bare the copper', async () => {
    const copperAt = await copperOf('made.kicad_pcb', kicadBoard(), BOARD)
    assert.deepEqual(copperAt('top', 8.1, 10.3), [true])
    assert.deepEqual(copperAt('top', 11.1, 10.3), [false])
    assert.deepEqual(copperAt('bottom', 30.1, 10.3), [true])
    assert.deepEqual(copperAt('bottom', 8.1, 10.3), [false])
    // The stored letter is an area, not the stroke of the stroke font.
    assert.deepEqual(copperAt('top', 22.1, 11.3), [true])
    assert.deepEqual(copperAt('top', 23.3, 11.3), [false])
})

test('letters on the mask layers of Altium boards bare the copper', async () => {
    const content = altiumBoard()
    const copperAt = await copperOf('made.PcbDoc', content, BOARD)
    const row = (y) =>
        Array.from({ length: 41 }, (_, step) =>
            copperAt('top', 6.03 + step * 0.1, y)
        ).filter(([isBare]) => isBare)
    assert.ok(row(10.3).length > 0)
    assert.equal(row(15.3).length, 0)

    const scene = await EcadScene3dService.prepare(
        EcadParserService.parseArrayBuffer('made.PcbDoc', content)
    )
    const { meshes } = await PcbAssemblyGeometryBuilder.build(scene, {
        includeModels: false
    })
    const colorOf = (number) =>
        meshes.find(({ name }) =>
            new RegExp(`^copper-top-text-${number}(-|$)`, 'u').test(name)
        ).color
    const bare = meshes.find(({ name }) => name.includes('-bare-')).color
    assert.deepEqual(colorOf(1), bare)
    assert.notDeepEqual(colorOf(2), bare)
})
