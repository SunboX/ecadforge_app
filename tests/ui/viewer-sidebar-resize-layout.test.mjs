import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

/**
 * Reads one source file of the browser app with single spaces only.
 * @param {string} path Path below `src/`.
 * @returns {Promise<string>}
 */
async function readSource(path) {
    const text = await readFile(
        new URL('../../src/' + path, import.meta.url),
        'utf8'
    )
    return text.replace(/\s+/gu, ' ')
}

test('the handle stands between sidebar and drawing and is named for everyone', async () => {
    const html = await readSource('index.html')
    const stage = /<section class="panel viewer-stage".*?<\/section>/u.exec(
        html
    )[0]
    const handle = /<div class="viewer-sidebar-resize"[^>]*>/u.exec(stage)[0]

    assert.ok(stage.indexOf('id="documentRail"') < stage.indexOf(handle))
    assert.ok(stage.indexOf(handle) < stage.indexOf('id="viewContent"'))
    for (const attribute of [
        'id="sidebarResizeHandle"',
        'role="separator"',
        'tabindex="0"',
        'aria-controls="documentRail"',
        'aria-orientation="vertical"',
        'data-i18n-attr="aria-label:sidebar.width,title:sidebar.resize"'
    ]) {
        assert.ok(handle.includes(attribute), attribute)
    }
})

test('the chosen width replaces the default width of both window sizes', async () => {
    const wide = await readSource('styles/24-viewer-sidebar.css')
    const small = await readSource('styles/24-viewer-sidebar-responsive.css')

    assert.match(
        wide,
        /\.viewer-stage\.is-sidebar-visible \{[^}]*grid-template-columns: var\(--viewer-sidebar-width, 32rem\) minmax\(0, 1fr\);/u
    )
    assert.match(
        small,
        /@media \(max-width: 1080px\) \{ \.viewer-stage\.is-sidebar-visible \{ grid-template-columns: var\(--viewer-sidebar-width, 26rem\) minmax\(0, 1fr\);/u
    )
})

test('the handle takes no grid cell and is only there beside an open sidebar', async () => {
    const css = await readSource('styles/24-viewer-sidebar-resize.css')
    const handle = /\.viewer-sidebar-resize \{[^}]*\}/u.exec(css)[0]

    assert.match(handle, /position: absolute;/u)
    assert.match(handle, /display: none;/u)
    // An open end would place the handle at the right edge of the stage.
    assert.match(handle, /grid-row: 1 \/ 2; grid-column: 1 \/ 2;/u)
    assert.match(handle, /cursor: col-resize; touch-action: none;/u)
    assert.match(
        css,
        /\.is-sidebar-visible:not\(\.is-sidebar-collapsed\) > \.viewer-sidebar-resize \{ display: grid; \}/u
    )
    assert.match(
        css,
        /@media \(max-width: 860px\) \{ [^{]*> \.viewer-sidebar-resize \{ display: none; \} \}/u
    )
    assert.match(
        await readSource('style.css'),
        /@import '\.\/styles\/24-viewer-sidebar-resize\.css';/u
    )
})

test('line and grip stand in the middle of the gap', async () => {
    const css = await readSource('styles/24-viewer-sidebar-resize.css')
    const handle = /\.viewer-sidebar-resize \{[^}]*\}/u.exec(css)[0]

    // A track that grows with the grip would shift both to the right.
    assert.match(
        handle,
        /grid-template: minmax\(0, 1fr\) \/ minmax\(0, 1fr\); place-items: center;/u
    )
    for (const selector of [
        String.raw`\.viewer-sidebar-resize::before`,
        String.raw`\.viewer-sidebar-resize__grip`
    ]) {
        assert.match(
            css,
            new RegExp(`${selector} \\{[^}]*grid-area: 1 / 1;`, 'u')
        )
    }
})

test('sidebar content wraps where the sidebar is narrow', async () => {
    const css = await readSource('styles/24-viewer-sidebar.css')
    const lists = await readSource('styles/24-viewer-sidebar-lists.css')

    for (const selector of ['preview-card', 'overview-row']) {
        assert.match(
            css,
            new RegExp(
                `\\.viewer-sidebar__${selector} \\{ display: flex; flex-wrap: wrap;`,
                'u'
            )
        )
    }
    assert.match(
        css,
        /\.viewer-sidebar__preview-copy strong \{[^}]*overflow-wrap: anywhere;/u
    )
    assert.match(
        lists,
        /\.viewer-sidebar__table th \{[^}]*overflow-wrap: anywhere;/u
    )
})
