import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

/**
 * Reads the main viewer stylesheet.
 * @returns {Promise<string>}
 */
async function readViewerStylesheet() {
    const cssPath = new URL('../../src/styles/20-viewer.css', import.meta.url)
    return readFile(cssPath, 'utf8')
}

/**
 * Verifies filled footprint regions retain the authored overlay color. Using
 * the generic translucent footprint fill exposes the stroke primitives that
 * make up dense native silkscreen artwork as duplicate dark geometry.
 */
test('viewer stylesheet keeps footprint regions in the overlay color', async () => {
    const css = await readViewerStylesheet()
    const regionBlock =
        css.match(/\.pcb-footprint-region\s*\{(?<rules>[\s\S]*?)\}/)?.groups
            ?.rules || ''

    assert.match(
        regionBlock,
        /fill:\s*var\(--pcb-footprint-region-fill,\s*var\(--pcb-footprint-track-color\)\);/
    )
    assert.doesNotMatch(regionBlock, /fill:\s*var\(--pcb-footprint-fill\);/)
})

/** Ensures KiCad outlines follow the active palette just like silk text. */
test('KiCad silkscreen drawings use the active footprint palette', async () => {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    const rules =
        css.match(/\.pcb-svg--kicad \.pcb-drawing--silk\s*\{([^}]+)\}/)?.[1] ||
        ''
    assert.match(rules, /fill:\s*var\(--pcb-footprint-fill\)/)
    assert.match(rules, /stroke:\s*var\(--pcb-footprint-track-color\)/)
})

/** Ensures the board view fills copper drawings only where the board fills them. */
test('KiCad copper drawings without a filling stay empty', async () => {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    const fills = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/gu)]
        .filter(
            ([, selector, rules]) =>
                selector.includes('.pcb-drawing--copper') &&
                /(?:^|[\s;])fill:/u.test(rules)
        )
        .flatMap(([, selector, rules]) =>
            selector
                .split(',')
                .filter((part) => part.includes('.pcb-drawing--copper'))
                .map((part) => [
                    part.includes(":not([fill='none'])"),
                    rules.match(/fill:\s*var\((--[a-z-]+)\)/u)?.[1]
                ])
        )

    // Copper of the other side has the colors of its areas.
    assert.deepEqual(fills, [
        [true, '--pcb-subsurface-fill'],
        [true, '--pcb-subsurface-fill'],
        [true, '--pcb-surface-fill']
    ])
})
