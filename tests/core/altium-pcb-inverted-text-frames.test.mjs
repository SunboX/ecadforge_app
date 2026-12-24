import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakeEmbeddedFonts } from '../helpers/FakeEmbeddedFonts.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'

const FONT = 'Made Blocks'
// The wide letter is six times as wide as the narrow one.
const LETTERS = {
    I: { advance: 250, box: [50, 0, 200, 700] },
    W: { advance: 1500, box: [60, 0, 1440, 700] }
}
// The letters of this font have a size of 100 mil in such a text.
const HEIGHT = 115
const MARGIN = 10
const TOP = 33
const BOTTOM = 34

/**
 * Opens an invented board with inverted texts on both sides, whose font comes
 * with the board.
 * @returns {object} Document model.
 */
function madeBoard() {
    const text = (layer, place, label, frame) =>
        FakeNativePcbDrawings.text(
            {
                layer,
                height: HEIGHT,
                isMirrored: layer === BOTTOM,
                margin: MARGIN,
                frame,
                font: FONT
            },
            place,
            label
        )

    return EcadParserService.parseArrayBuffer(
        'made/frames.PcbDoc',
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
                layerNames: {
                    [TOP]: 'Top Overlay',
                    [BOTTOM]: 'Bottom Overlay'
                },
                records: {
                    Texts6: [
                        text(TOP, [100, 400], 'WIW'),
                        text(TOP, [100, 100], 'WIW', {
                            width: 500,
                            height: 200,
                            point: 5
                        }),
                        text(BOTTOM, [900, 100], 'II')
                    ],
                    EmbeddedFonts6: [FakeEmbeddedFonts.record(FONT, LETTERS)]
                }
            }
        )
    )
}

/**
 * Reads the inverted texts of a drawing.
 * @param {object} documentModel Document model.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {{ label: string, start: string, frame: string }[]} Characters, start of the letters, and left and upper edge, width, and height of the frame, all from the place of the text.
 */
function drawnFrames(documentModel, side) {
    const numbers = (list) => list.map(Number).join(' ')

    return [
        ...EcadRendererService.renderPcb(documentModel, { side }).matchAll(
            /<text class="pcb-text__knockout-glyphs" x="([^"]*)" y="([^"]*)"[^>]*>([^<]*)<.*?"pcb-text__knockout-fill" x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/gu
        )
    ].map(([, x, y, label, ...frame]) => ({
        label,
        start: numbers([x, y]),
        frame: numbers(frame)
    }))
}

/**
 * Lets the browser measure all letters with one width until a test ends. It
 * takes a substitute until it has loaded the font of the board.
 * @param {import('node:test').TestContext} t Test.
 * @returns {{ width: number }} Width in parts of the font size.
 */
function measuringBrowser(t) {
    const measured = { width: 0 }
    const context = {
        font: '',
        measureText(text) {
            const size = Number(/([\d.]+)px/u.exec(context.font)?.[1])
            const width = text.length * measured.width * size
            return { width, actualBoundingBoxRight: width }
        }
    }
    const { document } = globalThis
    globalThis.document = {
        createElement: () => ({ getContext: () => context })
    }
    t.after(() => {
        globalThis.document = document
    })

    return measured
}

test('frames of inverted Altium texts fit the font of the board from the first drawing on', (t) => {
    const browser = measuringBrowser(t)

    // The substitute of the first drawing is narrow, later ones know better.
    for (const width of [0.3, 1.2]) {
        browser.width = width
        const documentModel = madeBoard()

        assert.deepEqual(
            drawnFrames(documentModel, 'top'),
            [
                { label: 'WIW', start: '-6 0', frame: '-10 -80 333 90' },
                { label: 'WIW', start: '87.5 -65', frame: '0 -200 500 200' }
            ],
            `top, letters of ${width}`
        )
        assert.deepEqual(
            drawnFrames(documentModel, 'bottom'),
            [{ label: 'II', start: '-5 0', frame: '-10 -80 60 90' }],
            `bottom, letters of ${width}`
        )
    }
})
