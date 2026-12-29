import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
    PcbScene3dCopperOutlineTextFactory,
    PcbScene3dDetailCoordinateNormalizer,
    PcbScene3dSilkscreenFactory
} from 'pcb-scene3d-viewer/scene3d'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeEmbeddedFonts } from '../helpers/FakeEmbeddedFonts.mjs'
import { FakeLetterCanvas } from '../helpers/FakeLetterCanvas.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'

const FONT = 'Made Blocks'
const LETTERS = {
    I: { advance: 250, box: [50, 0, 200, 700] },
    W: { advance: 1500, box: [60, 0, 1440, 700] }
}
/** The browser moves these letters closer together, Altium Designer does not. */
const PAIRS = { IW: -60, WI: -60 }
// The letters of this font have a size of 100 mil in such a text.
const HEIGHT = 115
const PIXELS_PER_MIL = 2
const LAYERS = {
    1: 'Top Layer',
    32: 'Bottom Layer',
    33: 'Top Overlay',
    34: 'Bottom Overlay'
}

/**
 * Opens an invented Altium board with the same text on four layers, in a font
 * that comes with the board.
 * @returns {object} Document model.
 */
function madeBoard() {
    return EcadParserService.parseArrayBuffer(
        'made/widths.PcbDoc',
        createNativePcbBuffer(
            [
                {
                    designator: 'U1',
                    footprint: 'BOX',
                    pads: [{ name: '1', x: 900, y: 500 }]
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 1000, y: 0 },
                    { x: 1000, y: 600 },
                    { x: 0, y: 600 }
                ],
                layerNames: LAYERS,
                records: {
                    Texts6: Object.keys(LAYERS).map((layer, index) =>
                        FakeNativePcbDrawings.text(
                            {
                                layer: Number(layer),
                                height: HEIGHT,
                                font: FONT,
                                owner: 0xffff
                            },
                            [300, 50 + 130 * index],
                            'IWI'
                        )
                    ),
                    EmbeddedFonts6: [FakeEmbeddedFonts.record(FONT, LETTERS)]
                }
            }
        )
    )
}

test('letters of Altium texts keep their distances in 3D when the browser moves pairs together', (t) => {
    FakeLetterCanvas.install(t, LETTERS, PAIRS)
    const scene = EcadScene3dService.build(madeBoard())
    const view = new THREE.Group()
    view.add(
        PcbScene3dSilkscreenFactory.buildGroup(
            THREE,
            scene.detail.silkscreen,
            31,
            -31,
            PcbScene3dDetailCoordinateNormalizer.create(scene)
        ),
        PcbScene3dCopperOutlineTextFactory.buildGroup(THREE, scene)
    )
    const pictures = []
    view.traverse((object) => {
        const image = object.material?.alphaMap?.image
        if (image) pictures.push(image)
    })
    const lines = pictures.flatMap(({ letterEdges }) =>
        Array.from({ length: letterEdges.length / 3 }, (_, line) =>
            letterEdges.slice(line * 3, line * 3 + 3)
        )
    )

    // Silkscreen and copper of both sides.
    assert.equal(lines.length, Object.keys(LAYERS).length)
    for (const [first, second, last] of lines) {
        const distance = ([left]) =>
            Math.round((left - first[0]) / PIXELS_PER_MIL)
        assert.deepEqual([distance(second), distance(last)], [26, 175])
    }
})
