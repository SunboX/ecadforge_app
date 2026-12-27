import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbScene3dShellRenderer } from 'pcb-scene3d-viewer'

/**
 * Reads one stylesheet with single spaces only.
 * @param {string} name File name below `src/styles/`.
 * @returns {Promise<string>}
 */
async function readStyles(name) {
    const text = await readFile(
        new URL('../../src/styles/' + name, import.meta.url),
        'utf8'
    )
    return text.replace(/\s+/gu, ' ')
}

/**
 * Returns the declarations of one rule.
 * @param {string} css Stylesheet.
 * @param {string} selector Selector of the rule.
 * @returns {string}
 */
function rule(css, selector) {
    const start = css.indexOf(selector + ' {')
    assert.notEqual(start, -1, selector)
    return css.slice(start, css.indexOf('}', start))
}

test('the small 3D preview gives the drawing the row that grows', async () => {
    const hero = await readStyles('15-hero.css')
    const scene = await readStyles('30-scene3d.css')
    const grid = rule(hero, '.hero-proof__scene .scene-3d')
    const areas = /grid-template-areas:((?: '[\w-]+')+);/u.exec(grid)?.[1]
    const rows = /grid-template-rows: ([^;]+);/u.exec(grid)?.[1]

    // One row for each name. A name without a visible part would take the
    // growing row and push the drawing into a row without any height.
    assert.equal(areas, " 'header' 'stage'")
    assert.equal(rows, 'auto minmax(0, 1fr)')
    assert.match(rule(scene, '.scene-3d__stage'), /grid-area: stage;/u)
    assert.match(
        rule(scene, '.scene-3d .svg-panel__header'),
        /grid-area: header;/u
    )

    const hidden = /((?:\.hero-proof__scene \.[\w-]+,? )+)\{ display: none; \}/u
        .exec(hero)?.[1]
        .match(/scene-3d__[\w-]+/gu)
    const parts = [
        ...PcbScene3dShellRenderer.render({
            kind: 'pcb',
            pcb: {
                boardOutline: { widthMil: 1000, heightMil: 800 },
                components: []
            },
            bom: []
        }).matchAll(/class="(scene-3d__(?:toolbar|diagnostics|stats))"/gu)
    ].map((match) => match[1])
    assert.ok(parts.includes('scene-3d__toolbar'))
    for (const part of parts) assert.ok(hidden.includes(part), part)
})

test('files over the page mark the panel of the viewer above its content', async () => {
    const css = await readStyles('20-viewer.css')

    assert.match(rule(css, '.viewer-stage.is-dragover'), /position: relative;/u)
    const mark = rule(css, '.viewer-stage.is-dragover::after')
    assert.match(mark, /position: absolute; inset: 0;/u)
    // The mark must not become the target of the drag itself.
    assert.match(mark, /pointer-events: none;/u)
})

test('the switcher and live previews use a single full-width illustration area', async () => {
    const start = await readStyles('64-start.css')
    const art = await readStyles('65-preview.css')
    const screen = rule(start, '#heroPreviewScreen')
    assert.match(screen, /position: absolute;/u)
    assert.match(screen, /grid-area: 1\s*\/\s*1\s*\/\s*2\s*\/\s*-1;/u)
    assert.match(screen, /border: 0;/u)
    assert.doesNotMatch(start, /#heroPreviewScreen:has\(img\)/u)
    assert.match(start, /#heroPreviewClose \{[^}]*position: absolute;/u)
    assert.match(
        rule(art, '#heroPreviewScreen .hero-proof__scene'),
        /pointer-events: auto;/u
    )
    assert.match(
        rule(art, '#heroPreviewScreen .scene-3d'),
        /grid-template-areas: 'stage';/u
    )
    assert.match(art, /prefers-reduced-motion: no-preference/u)
})

test('the preview and workspace share a silhouette shadow on the 3D canvas', async () => {
    const scene = await readStyles('30-scene3d.css')
    const palette = await readStyles('60-foundations.css')
    const preview = await readStyles('65-preview.css')
    assert.match(
        rule(scene, '.scene-3d__canvas-mount'),
        /filter: drop-shadow\(0 28px 20px var\(--art-shadow\)\);/u
    )
    assert.match(rule(palette, ':root'), /--art-shadow: #0e264b3b;/u)
    assert.match(
        rule(palette, ":root[data-theme='dark']"),
        /--art-shadow: #0207128a;/u
    )
    assert.doesNotMatch(
        rule(preview, '#heroPreviewScreen .scene-3d__canvas-mount'),
        /filter:/u
    )
})
