import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('the arrow of a layer group is drawn in the color of its text', async () => {
    const css = await readFile(
        new URL(
            '../../src/styles/24-viewer-sidebar-lists.css',
            import.meta.url
        ),
        'utf8'
    )
    const rule =
        /\.viewer-sidebar__layer-group-disclosure \.icon \{([^}]*)\}/u.exec(
            css
        )[1]

    // Without a stroke the arrow is a black area, which nobody sees on the
    // dark theme.
    assert.match(rule, /fill: none;/u)
    assert.match(rule, /stroke: currentColor;/u)
})
