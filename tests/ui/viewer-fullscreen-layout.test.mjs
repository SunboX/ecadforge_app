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

test('the fullscreen button stands in the viewer tabs and is named by its text', async () => {
    const html = await readSource('index.html')
    const tabs = /<nav class="panel view-tabs".*?<\/nav>/u.exec(html)[0]
    const button = /<button[^>]*id="fullscreenToggle".*?<\/button>/u.exec(
        tabs
    )[0]

    assert.match(button, /type="button"/u)
    assert.match(button, /data-i18n-attr="title:view\.fullscreenEnter"/u)
    assert.match(
        button,
        /id="fullscreenToggleLabel" data-i18n="view\.fullscreenEnter" >Fullscreen</u
    )
    // A `data-view` would make the button one of the tabs.
    assert.doesNotMatch(button, /data-view|aria-label/u)
})

test('the button is only there while a document is open', async () => {
    const css = await readSource('styles/28-viewer-fullscreen.css')
    assert.match(
        css,
        /body:not\(\.is-viewer-mode\) \.view-tabs__fullscreen,[^{]*\{ display: none; \}/u
    )
})

test('fullscreen takes away the page around the document, not the tabs or messages', async () => {
    const css = await readSource('styles/28-viewer-fullscreen.css')
    const hidden =
        /\.is-viewer-fullscreen :is\(([^)]*)\) \{ display: none; \}/u.exec(
            css
        )[1]

    assert.deepEqual(hidden.split(', '), [
        '.topbar',
        '.page-footer',
        '.pcb-styler-cta'
    ])
    assert.doesNotMatch(css, /\.viewer-status|dialog/u)
    assert.match(
        await readSource('style.css'),
        /@import '\.\/styles\/28-viewer-fullscreen\.css';/u
    )
})
