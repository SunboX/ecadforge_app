import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewScene3dShellRenderer } from '../../src/ui/AppViewScene3dShellRenderer.mjs'

test('every text that the app adds to the 3D shell follows the language', () => {
    const markup = AppViewScene3dShellRenderer.render(
        {
            kind: 'pcb',
            pcb: {
                boardOutline: { widthMil: 1000, heightMil: 800 },
                components: []
            },
            bom: []
        },
        (key) => `[${key}]`
    )
    // The inspector and the loading activity are written by their owners.
    const shell = markup.replace(
        /<section class="scene-3d__selection".*?<\/section>/u,
        ''
    )
    const shown = new Set(
        [...shell.matchAll(/\[([\w.]+)\]/gu)].map(([, key]) => key)
    )
    const bound = new Set(
        [...shell.matchAll(/data-scene-3d-i18n="([^"]+)"/gu)].flatMap(
            ([, binding]) =>
                binding.split(',').map((entry) => entry.split(':')[1])
        )
    )

    for (const key of [
        'scene3d.hideControls',
        'scene3d.showControls',
        'scene3d.autoSearchModels',
        'scene3d.modelSearchHint',
        'viewport.interactWithView'
    ]) {
        assert.ok(shown.has(key), key)
    }
    assert.deepEqual([...bound].sort(), [...shown].sort())
})
