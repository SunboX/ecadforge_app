import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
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

test('declarations for the sliders win over all others', () => {
    // Programs without variables take the number in front.
    const share = (value) => `calc(${value} * var(--pcb-own-opacity, 1))`
    const colors = (value) =>
        `fill-opacity: ${value} !important; stroke-opacity: ${value} !important;`

    assert.equal(SvgFadeCss.OPAQUE, 'opacity: 1 !important; ' + colors(1))
    assert.equal(SvgFadeCss.whole(0), 'opacity: 0 !important;')
    assert.equal(
        SvgFadeCss.shareOfColors(0.5),
        `${colors(0.5)} ${colors(share(0.5))}`
    )
    assert.equal(
        SvgFadeCss.shareOfWhole(0.5),
        `opacity: 0.5 !important; opacity: ${share(0.5)} !important; ${colors(1)}`
    )
})

test('shapes state their opacity a second time for the sliders', async () => {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
        .map(([, selector, body]) => ({
            selector: selector.trim(),
            own: /--pcb-own-opacity: ([^;]+);/u.exec(body)?.[1],
            colors: [
                ...body.matchAll(/(?:fill|stroke)-opacity: ([^;!]+)[;!]/gu)
            ].map(([, value]) => value.trim())
        }))
        .filter(({ colors }) => colors.some((value) => value !== '1'))

    for (const format of ['kicad', 'gerber', 'circuitjson']) {
        assert.ok(
            rules.some(({ selector }) => selector.includes('--' + format)),
            format
        )
    }
    for (const { selector, own, colors } of rules) {
        assert.deepEqual([...new Set(colors)], [own], selector)
    }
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
