import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakeEmbeddedFonts } from '../helpers/FakeEmbeddedFonts.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePage } from '../helpers/FakePage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = (
    await Promise.all(
        ['20-viewer', '23-pcb-text', '25-kicad-pcb'].map((name) =>
            readFile(
                new URL(`../../src/styles/${name}.css`, import.meta.url),
                'utf8'
            )
        )
    )
).join('\n')
const FONT = 'Made Blocks'
// A shorter name was written over a longer one.
const LEFTOVERS = FONT + '\0ial Narrow'
const LETTERS = {
    I: { advance: 250, box: [50, 0, 200, 700] },
    W: { advance: 1500, box: [60, 0, 1440, 700] }
}
// The letters of the font have a size of 100 mil in such a text.
const HEIGHT = 115
const LAYERS = {
    1: 'Top Layer',
    32: 'Bottom Layer',
    33: 'Top Overlay',
    34: 'Bottom Overlay',
    57: 'Mechanical 1'
}

/**
 * Opens an invented board with a font of its own.
 * @param {{ layer: number, font?: string, isBold?: boolean }[]} texts Layer and font of the texts.
 * @returns {object} Document model.
 */
function madeBoard(texts) {
    return EcadParserService.parseArrayBuffer(
        'made/fonts.PcbDoc',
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
                    Texts6: texts.map((text, index) =>
                        FakeNativePcbDrawings.text(
                            { height: HEIGHT, owner: 0xffff, ...text },
                            [100, 50 + 80 * index],
                            'WI'
                        )
                    ),
                    EmbeddedFonts6: [FakeEmbeddedFonts.record(FONT, LETTERS)]
                }
            }
        )
    )
}

/**
 * Reads how the texts of a board look in the page.
 * @param {object} documentModel Document model.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {Record<string, (string | undefined)[]>} Font, size, and weight by the number of the text.
 */
function shownTexts(documentModel, side) {
    const markup = EcadRendererService.renderPcb(documentModel, { side })
    const drawing = FakePage.mount(markup)
    const paint = new SvgPaint(SHEET, drawing)

    return Object.fromEntries(
        drawing
            .querySelectorAll('text.pcb-text')
            .map((text) => [
                /\d+$/u.exec(text.getAttribute('data-element-key'))[0],
                ['font-family', 'font-size', 'font-weight'].map((property) =>
                    paint.value(text, property)
                )
            ])
    )
}

test('outline texts of Altium boards have the size and the weight of their file', () => {
    const documentModel = madeBoard([
        { layer: 33, font: FONT },
        { layer: 33, font: LEFTOVERS },
        { layer: 33, font: LEFTOVERS, isBold: true },
        { layer: 1, font: LEFTOVERS },
        { layer: 57, font: LEFTOVERS },
        { layer: 34, font: LEFTOVERS },
        { layer: 32, font: LEFTOVERS, isBold: true }
    ])
    const regular = [FONT, '100', '400']
    const bold = [FONT, '100', '700']

    assert.deepEqual(shownTexts(documentModel, 'top'), {
        0: regular,
        1: regular,
        2: bold,
        3: regular,
        4: regular
    })
    assert.deepEqual(shownTexts(documentModel, 'bottom'), {
        4: regular,
        5: regular,
        6: bold
    })
})

test('stroke texts of Altium boards are lines without a filling', () => {
    const drawing = FakePage.mount(
        EcadRendererService.renderPcb(
            madeBoard([
                { layer: 33 },
                { layer: 33, isBold: true },
                { layer: 1 },
                { layer: 57 }
            ]),
            { side: 'top' }
        )
    )
    const paint = new SvgPaint(SHEET, drawing)
    const strokes = drawing.querySelectorAll('path.pcb-text')

    assert.equal(drawing.querySelectorAll('text.pcb-text').length, 0)
    assert.equal(strokes.length, 4)
    for (const text of strokes) {
        const isCopper = text.getAttribute('data-element-key') === 'pcb-text-2'
        assert.equal(paint.value(text, 'fill'), 'none')
        assert.equal(
            paint.value(text, 'stroke'),
            isCopper
                ? 'var(--pcb-surface-track-color)'
                : 'var(--pcb-footprint-track-color)'
        )
    }
})

test('captions of barcodes on Altium boards stay bold', () => {
    const barcode = FakePage.mount(
        '<svg><g class="pcb-text pcb-text--barcode">' +
            '<text class="pcb-barcode__caption" font-size="4">12</text></g></svg>'
    )
    const [caption] = barcode.querySelectorAll('text')

    assert.equal(
        new SvgPaint(SHEET, barcode).value(caption, 'font-weight'),
        '700'
    )
})
