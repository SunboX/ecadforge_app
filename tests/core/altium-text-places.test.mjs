import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeEmbeddedFonts } from '../helpers/FakeEmbeddedFonts.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'

const FONT = 'Made Blocks'
const LETTERS = { W: { advance: 1500, box: [60, 0, 1440, 700] } }
// The letters of this font have a size of 100 mil in such a text, so 6 mil
// lie between the start of the letter and what is visible of it.
const HEIGHT = 115
const ROOM = 6
const PLACE = [400, 300]
const LAYERS = {
    1: 'Top Layer',
    32: 'Bottom Layer',
    33: 'Top Overlay',
    34: 'Bottom Overlay'
}

/**
 * Opens an invented Altium board with one text.
 * @param {{ layer: number, font?: string, rotation?: number, isMirrored?: boolean }} text Fields of the text.
 * @returns {object} Document model.
 */
function madeBoard(text) {
    return EcadParserService.parseArrayBuffer(
        'made/places.PcbDoc',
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
                    Texts6: [
                        FakeNativePcbDrawings.text(
                            { height: HEIGHT, owner: 0xffff, ...text },
                            PLACE,
                            'W'
                        )
                    ],
                    EmbeddedFonts6: [FakeEmbeddedFonts.record(FONT, LETTERS)]
                }
            }
        )
    )
}

/**
 * Finds where the board view and the 3D view start the text of a board.
 * @param {{ layer: number, font?: string, rotation?: number, isMirrored?: boolean }} text Fields of the text.
 * @returns {{ drawn: number[], scene: number[] }} Places on the board.
 */
function starts(text) {
    const documentModel = madeBoard(text)
    const side = [1, 33].includes(text.layer) ? 'top' : 'bottom'
    const markup = EcadRendererService.renderPcb(documentModel, { side })
    const drawn =
        /<(?:text|path) class="pcb-text [^>]*translate\(([-\d.]+) ([-\d.]+)\)/u
            .exec(markup)
            .slice(1)
            .map(Number)
    const { silkscreen, copperTexts } =
        EcadScene3dService.build(documentModel).detail
    const [{ x, y }] = [...silkscreen[side].texts, ...copperTexts]

    return { drawn, scene: [x, y] }
}

/**
 * Tells how far an outline text starts from where a stroke text does, which
 * starts at the place that the file states.
 * @param {{ layer: number, rotation?: number, isMirrored?: boolean }} text Fields of the text.
 * @returns {{ drawn: number[], scene: number[] }} Way to the right and down.
 */
function moved(text) {
    const stroke = starts(text)
    const outline = starts({ ...text, font: FONT })
    const way = (view) =>
        outline[view].map(
            (value, axis) =>
                Math.round((value - stroke[view][axis]) * 100) / 100 + 0
        )

    return { drawn: way('drawn'), scene: way('scene') }
}

test('outline texts of Altium boards start with the visible edge of their first letter', () => {
    for (const layer of [1, 33]) {
        const left = [-ROOM, 0]
        assert.deepEqual(moved({ layer }), { drawn: left, scene: left })
    }
    // A text that is turned to the left runs up, so its start moves down.
    const down = [0, ROOM]
    assert.deepEqual(moved({ layer: 33, rotation: 90 }), {
        drawn: down,
        scene: down
    })
})

test('outline texts on the bottom of Altium boards run and start the other way', () => {
    for (const layer of [32, 34]) {
        const { drawn, scene } = moved({ layer, isMirrored: true })
        assert.deepEqual(scene, [ROOM, 0])
        // The board view shows the bottom from below.
        assert.deepEqual(drawn.map(Math.abs), [ROOM, 0])
    }
})
