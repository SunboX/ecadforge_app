import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { AppViewScene3dShellRenderer } from '../../src/ui/AppViewScene3dShellRenderer.mjs'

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

/**
 * Renders the 3D view of a small board.
 * @param {((key: string) => string) | null} translate Translation lookup.
 * @returns {string}
 */
function renderShell(translate) {
    return AppViewScene3dShellRenderer.render(
        {
            kind: 'pcb',
            pcb: {
                boardOutline: { widthMil: 1000, heightMil: 800 },
                components: []
            },
            bom: []
        },
        translate
    )
}

test('the toolbar of the 3D view ends with the buttons for its sidebar', () => {
    const markup = renderShell(null)
    const toolbar =
        /<div class="scene-3d__toolbar".*?<\/div><div class="scene-3d__stage"/u.exec(
            markup
        )[0]
    const buttons = toolbar.match(
        /<button class="scene-3d__controls-toggle".*?<\/button>/gu
    )

    assert.equal(buttons.length, 2)
    assert.match(buttons[0], /data-icon="layout-sidebar-right-collapse"/)
    assert.match(buttons[1], /data-icon="layout-sidebar-right-expand"/)
    assert.ok(
        toolbar.endsWith(buttons[1] + '</div><div class="scene-3d__stage"')
    )
    for (const [index, action, key, label] of [
        [0, 'hide', 'scene3d.hideControls', 'Hide 3D sidebar'],
        [1, 'show', 'scene3d.showControls', 'Show 3D sidebar']
    ]) {
        for (const attribute of [
            'type="button"',
            `data-scene-3d-controls-action="${action}"`,
            `title="${label}"`,
            `aria-label="${label}"`,
            `data-scene-3d-i18n="title:${key},aria-label:${key}"`
        ]) {
            assert.ok(buttons[index].includes(attribute), attribute)
        }
    }
})

test('the buttons for the 3D sidebar take translated names as text', () => {
    const markup = renderShell((key) =>
        key === 'scene3d.hideControls' ? '"<$&>"' : key
    )

    assert.ok(markup.includes('aria-label="&quot;&lt;$&amp;&gt;&quot;"'))
})

test('a hidden 3D sidebar leaves its room to the board', async () => {
    const css = await readSource('styles/31-scene3d-controls-toggle.css')

    assert.match(
        css,
        /\.is-scene-3d-controls-collapsed \.scene-3d__stage \{ grid-template-columns: minmax\(0, 1fr\); \}/u
    )
    assert.match(
        css,
        /\.viewer-stage:not\(\.is-scene-3d-controls-collapsed\) \[data-scene-3d-controls-action='show'\], \.is-scene-3d-controls-collapsed \[data-scene-3d-controls-action='hide'\], \.is-scene-3d-controls-collapsed \.scene-3d__controls \{ display: none; \}/u
    )
    // The later import outranks the default columns of the same weight.
    assert.match(
        await readSource('style.css'),
        /30-scene3d\.css'; @import '\.\/styles\/31-scene3d-controls-toggle\.css';/u
    )
    assert.match(
        await readSource('main.mjs'),
        /new Scene3dControlsToggleController\(document, \{ storage: resolveBrowserStorage\(\) \}\)/u
    )
})
