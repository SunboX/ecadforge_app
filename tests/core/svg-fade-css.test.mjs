import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbObjectOpacityCssRenderer } from '../../src/core/PcbObjectOpacityCssRenderer.mjs'
import { SvgFadeCss } from '../../src/core/SvgFadeCss.mjs'

test('single shapes fade through their colors, groups and texts as a whole', () => {
    assert.equal(
        SvgFadeCss.render(['.a', '.b'], 0.5),
        '.a:is(g, text), .b:is(g, text)' +
            ' { opacity: 0.5; fill-opacity: 1; stroke-opacity: 1; }' +
            '.a:not(g, text), .b:not(g, text)' +
            ' { fill-opacity: 0.5; stroke-opacity: 0.5; }'
    )
})

test('rules can win over all others', () => {
    const rules = SvgFadeCss.render(['.a'], 0.5, { isImportant: true })

    assert.equal(rules.match(/: /gu).length, 5)
    assert.equal(rules.match(/ !important;/gu).length, 5)
    assert.equal(SvgFadeCss.OPAQUE.match(/ !important;/gu).length, 3)
})

test('elements that vanish or have translucent colors get one opacity', () => {
    assert.equal(SvgFadeCss.render(['.a', '.b'], 0), '.a, .b { opacity: 0; }')
    assert.equal(
        SvgFadeCss.render(['.a'], 0.5, { isImportant: true, isWhole: true }),
        '.a { opacity: 0.5 !important; }'
    )
})

test('sliders keep the look of keepouts and leave out unknown objects', () => {
    const rules = PcbObjectOpacityCssRenderer.render(['zones', 'unknown'], {
        keepouts: 30,
        pads: 60
    })

    assert.ok(
        rules.includes('.pcb-svg .pcb-keepout { opacity: 0.3 !important; }')
    )
    assert.ok(rules.includes('.pcb-svg .pcb-zone { opacity: 0 !important; }'))
    assert.ok(
        rules.includes(
            '.pcb-svg .pcb-pad:not(g, text)' +
                ' { fill-opacity: 0.6 !important; stroke-opacity: 0.6 !important; }'
        )
    )
    assert.doesNotMatch(rules, /undefined|unknown/u)
})

test('no shape of the board palette is painted on a surface of its own', async () => {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    const values = [...css.matchAll(/(?<=[\s;{])opacity:\s*([^;]+);/gu)]

    assert.ok(css.includes('fill-opacity: 0.96;'))
    assert.deepEqual(
        [...new Set(values.map(([, value]) => parseFloat(value)))],
        [1]
    )
})
