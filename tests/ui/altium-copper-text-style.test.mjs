import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

test('texts on the copper of Altium boards have the color of copper', async () => {
    // A made-up board in the text format with a text on its top layer.
    const source = [
        '|RECORD=Board|LAYER1NAME=Top Layer|LAYER32NAME=Bottom Layer' +
            '|KIND0=0|VX0=0mil|VY0=0mil|KIND1=0|VX1=900mil|VY1=0mil' +
            '|KIND2=0|VX2=900mil|VY2=500mil|KIND3=0|VX3=0mil|VY3=500mil',
        '|RECORD=Text|TEXT=H|LAYER=TOP|X=300mil|Y=200mil|HEIGHT=100mil|WIDTH=10mil'
    ].join('\r\n')
    const markup = EcadRendererService.renderPcb(
        EcadParserService.parseArrayBuffer(
            'made/texts.PcbDoc',
            new TextEncoder().encode(source).buffer
        ),
        { side: 'top' }
    )
    const styles = await readFile(
        new URL('../../src/styles/23-pcb-text.css', import.meta.url),
        'utf8'
    )
    const [, selectors] =
        styles.match(
            /([^{}]*)\{\s*fill: var\(--pcb-surface-track-color\);\s*\}/u
        ) || []

    // The strokes state their color themselves, and the rule is for letters.
    assert.match(
        markup,
        /<g class="pcb-copper-texts"[^>]*>\s*<path [^>]*stroke="var\(--pcb-surface-track-color\)"[^>]*><title>H</u
    )
    assert.deepEqual(
        selectors.split(',').map((selector) => selector.trim()),
        [
            '.pcb-svg--altium .pcb-copper-texts .pcb-text',
            '.pcb-svg--altium .pcb-copper-texts .pcb-text__knockout-fill'
        ]
    )
})
