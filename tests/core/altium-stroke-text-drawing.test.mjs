import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

const HEIGHT = 60
const PEN = 10

/**
 * Draws an invented Altium board of 2000 by 1000 mil in the text format.
 * @param {Record<string, string | number>} text Fields of its only text.
 * @param {'top' | 'bottom'} [side] Board side.
 * @returns {string}
 */
function draw(text, side = 'top') {
    const corners = [
        [0, 0],
        [2000, 0],
        [2000, 1000],
        [0, 1000]
    ].map(
        ([x, y], index) =>
            `|KIND${index}=0|VX${index}=${x}mil|VY${index}=${y}mil`
    )
    const fields = {
        RECORD: 'Text',
        TEXT: 'HL',
        HEIGHT: `${HEIGHT}mil`,
        WIDTH: `${PEN}mil`,
        X: '700mil',
        Y: '400mil',
        LAYER: 'TOPOVERLAY',
        ...text
    }
    const source = [
        '|RECORD=Board' +
            '|LAYER1NAME=Top Layer|LAYER32NAME=Bottom Layer' +
            '|LAYER33NAME=Top Overlay|LAYER34NAME=Bottom Overlay' +
            corners.join(''),
        Object.entries(fields)
            .map(([name, value]) => `|${name}=${value}`)
            .join('')
    ].join('\r\n')

    return EcadRendererService.renderPcb(
        EcadParserService.parseArrayBuffer(
            'made/strokes.PcbDoc',
            new TextEncoder().encode(source).buffer
        ),
        { side }
    )
}

/**
 * Reads the shape of the only text of a drawing.
 * @param {string} markup Drawing.
 * @returns {{ d: string, transform: string, pen: number }}
 */
function strokes(markup) {
    const [tag, ...others] = markup.match(/<path class="pcb-text [^>]*>/gu)
    assert.deepEqual(others, [])
    const read = (name) => new RegExp(` ${name}="([^"]*)"`, 'u').exec(tag)[1]

    return {
        d: read('d'),
        transform: read('transform'),
        pen: Number(read('stroke-width'))
    }
}

test('stroke texts of Altium boards are drawn with the strokes of their font', () => {
    const drawn = strokes(draw({}))

    // A letter is four sixths of its height wide, and the next one starts two
    // sixths further.
    assert.equal(
        drawn.d,
        'M0 -60L0 0M0 -30L40 -30M40 -60L40 0M60 -60L60 0L100 0'
    )
    assert.equal(drawn.pen, PEN)
    assert.match(drawn.transform, /^translate\(700 [\d.]+\) rotate\(0\)$/u)
})

test('stroke texts on the bottom of Altium boards can be read from below', () => {
    const top = strokes(draw({}))
    const markup = draw({ LAYER: 'BOTTOMOVERLAY', MIRROR: 'TRUE' }, 'bottom')
    const bottom = strokes(markup)

    assert.equal(bottom.d, top.d)
    // The board is turned over with all of its texts, and the mirrored strokes
    // run the right way again.
    assert.match(
        markup,
        /<g class="pcb-texts"[^>]* transform="translate\(2000 0\) scale\(-1 1\)"/u
    )
    assert.equal(bottom.transform, `${top.transform} scale(-1 1)`)
})
