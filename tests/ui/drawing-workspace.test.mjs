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
