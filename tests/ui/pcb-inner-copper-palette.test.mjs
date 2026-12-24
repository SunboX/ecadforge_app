import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

/** Kinds of copper in the board view of KiCad files, with what colors them. */
const COPPER = [
    ['.pcb-zone', 'fill', '--pcb-subsurface-fill'],
    [':is(line, path).pcb-segment', 'stroke', '--pcb-subsurface-track-color'],
    ['path.pcb-arc', 'stroke', '--pcb-subsurface-track-color'],
    ['.pcb-drawing--copper', 'stroke', '--pcb-subsurface-track-color'],
    ['.pcb-barcode__bars--copper', 'fill', '--pcb-subsurface-track-color'],
    ['.pcb-label', 'stroke', '--pcb-subsurface-track-color']
]

/**
 * Reads the rules of the board palette.
 * @returns {Promise<{ selectors: string[], body: string }[]>}
 */
async function readRules() {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    return [
        ...css
            .replace(/\/\*[\s\S]*?\*\//gu, '')
            .matchAll(/([^{}]+)\{([^{}]*)\}/gu)
    ].map(([, selectors, body]) => ({
        selectors: selectors
            .split(/,\s*\n/u)
            .map((selector) => selector.trim().replace(/\s+/gu, ' ')),
        body
    }))
}

test('copper inside of KiCad boards never looks like copper on the surface', async () => {
    const rules = await readRules()
    for (const [kind, property, color] of COPPER) {
        const selector = `.pcb-svg--kicad ${kind}[data-layer^='In']`
        const rule = rules.find(({ selectors }) => selectors.includes(selector))

        assert.ok(rule, selector)
        assert.ok(rule.body.includes(`${property}: var(${color});`), selector)
    }
})

test('pads inside of KiCad boards look like those of the other side', async () => {
    const rules = await readRules()
    for (const side of ['top', 'bottom']) {
        const rule = rules.find(({ selectors }) =>
            selectors.some(
                (selector) =>
                    selector.startsWith(
                        `.pcb-svg--kicad.pcb-svg--${side} .pcb-pad`
                    ) && selector.includes("[data-layer-key^='In']")
            )
        )

        assert.match(rule?.body || '', /fill: var\(--pcb-subsurface-track/u)
    }
})
