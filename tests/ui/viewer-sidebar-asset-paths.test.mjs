import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

test('ViewerSidebarRenderer tells files with the same name apart by their folder', () => {
    const html = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        documents: [],
        sessionAssets: [
            { name: 'twin.wrl', relativePath: 'pack/a/twin.wrl' },
            { name: 'twin.wrl', relativePath: 'pack/"b"/twin.wrl' },
            { name: 'alone.wrl' }
        ]
    })

    assert.deepEqual(
        [
            ...html.matchAll(
                /<span class="viewer-sidebar__row" title="([^"]*)"><strong>([^<]*)/gu
            )
        ].map((match) => match.slice(1)),
        [
            ['pack/a/twin.wrl', 'twin.wrl'],
            ['pack/&quot;b&quot;/twin.wrl', 'twin.wrl'],
            ['alone.wrl', 'alone.wrl']
        ]
    )
})
