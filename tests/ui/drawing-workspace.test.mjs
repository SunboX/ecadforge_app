import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = (
    await readFile(
        new URL('../../src/styles/63-drawing.css', import.meta.url),
        'utf8'
    )
).replace(/\s+/gu, ' ')

test('a narrow 3D viewport leaves room to reach and scroll its model controls', () => {
    const phone = css.slice(css.indexOf('@media (max-width: 760px)'))
    assert.match(
        phone,
        /\.scene-3d__stage \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto;/u
    )
    assert.match(phone, /\.scene-3d__viewport \{[^}]*min-height: 0;/u)
    assert.match(
        phone,
        /\.scene-3d__controls \{[^}]*max-height:[^}]*overflow-y: auto;/u
    )
})

test('the part references and search stay visible while scrolling a wide BOM', () => {
    const table = css.slice(
        css.indexOf('@container viewer-main (max-width: 46rem)')
    )
    assert.match(
        table,
        /\.bom-table :is\(td, th\):first-child \{[^}]*position: sticky; left: 0;/u
    )
    assert.match(
        table,
        /\.bom-panel__toolbar[^}]*position: sticky; left: 0; width: 100cqi;/u
    )
})

test('the mobile 3D canvas keeps its own height above the model controls', async () => {
    const workspace = await readFile(
        new URL('../../src/styles/61-workspace.css', import.meta.url),
        'utf8'
    )
    const mobile = workspace
        .split('@media (max-width: 860px)')[1]
        .split('@media')[0]
        .replace(/\s+/gu, ' ')
    const scope = 'body.is-viewer-mode.is-viewer-3d:not(.is-viewer-fullscreen)'
    assert.ok(
        mobile.includes(
            scope +
                ' #viewerStage.is-sidebar-visible { grid-template-rows: minmax(max(22rem, 55dvh), auto) auto auto;'
        )
    )
    assert.ok(
        mobile.includes(
            scope +
                ' #viewerStage .viewer-main { height: auto; contain: inline-size;'
        )
    )
    assert.ok(
        mobile.includes(
            scope +
                ' .viewer-main .scene-3d__viewport { min-height: clamp(17rem, min(100vw, 55svh), 34rem);'
        )
    )
})
