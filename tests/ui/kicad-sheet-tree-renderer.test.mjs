import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { KicadSheetTreeRenderer } from '../../src/ui/KicadSheetTreeRenderer.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

/**
 * @param {string[]} path Session ids from the root to this occurrence.
 * @param {string} fileName Full name of the loaded file.
 * @param {object[]} [children] Linked pages.
 * @param {boolean} [selected] Whether this occurrence is selected.
 * @returns {object} One tree position.
 */
function node(path, fileName, children = [], selected = false) {
    return {
        entry: { id: path.at(-1), documentModel: { fileName } },
        path,
        children,
        selected
    }
}

test('disclosures and document buttons carry distinct paths for a reused sheet', () => {
    const roots = [
        node(['A'], 'archive/sub/a.kicad_sch', [
            node(['A', 'C'], 'archive/sub/shared.kicad_sch')
        ]),
        node(['B'], 'archive/sub/b.kicad_sch', [
            node(['B', 'C'], 'archive/sub/shared.kicad_sch', [], true)
        ])
    ]
    const html = KicadSheetTreeRenderer.render(roots, () => 'Toggle {file}')
    assert.equal(html.match(/<ul /gu).length, 3)
    assert.equal(html.match(/aria-expanded="true"/gu).length, 2)
    assert.match(
        html,
        /data-sheet-toggle="\[&quot;A&quot;\]" aria-expanded="true" aria-label="Toggle a\.kicad_sch"/u
    )
    assert.match(
        html,
        /data-document-id="C" aria-pressed="false" data-sheet-path="\[&quot;A&quot;,&quot;C&quot;\]"/u
    )
    assert.match(
        html,
        /data-document-id="C" aria-pressed="true" data-sheet-path="\[&quot;B&quot;,&quot;C&quot;\]"/u
    )
})

test('the tree escapes filenames and quoted session ids in titles, controls and JSON paths', () => {
    const html = KicadSheetTreeRenderer.render(
        [
            node(['X"&'], 'dir\\A"<b>&.kicad_sch', [
                node(['X"&', 'D'], 'd.kicad_sch')
            ])
        ],
        () => 'Toggle "{file}"'
    )
    assert.ok(html.includes('title="dir\\A&quot;&lt;b&gt;&amp;.kicad_sch"'))
    assert.ok(html.includes('<strong>A&quot;&lt;b&gt;&amp;.kicad_sch</strong>'))
    assert.ok(html.includes('data-document-id="X&quot;&amp;"'))
    assert.ok(html.includes('data-sheet-toggle="[&quot;X\\&quot;&amp;&quot;]"'))
    assert.ok(
        html.includes(
            'aria-label="Toggle &quot;A&quot;&lt;b&gt;&amp;.kicad_sch&quot;"'
        )
    )
    assert.doesNotMatch(html, /<b>/u)
})

/**
 * @param {Record<string, string[]>} links Fake schematic names and their relative links.
 * @returns {Promise<string>} Rendered project panel for the parsed session.
 */
async function project(links) {
    const { documents } = await EcadParserService.parseEntries(
        Object.entries(links).map(([name, paths]) => {
            const sheets = paths.map(
                (path, i) =>
                    `(sheet (at 20 ${20 + 20 * i}) (size 45 14)
                    (property "Sheetname" "Part${i}") (property "Sheetfile" "${path}"))`
            )
            const source = `(kicad_sch (version 20260306) (generator "fake")
                (uuid "00000000-0000-0000-0000-000000000001") (paper "A4")
                (lib_symbols) ${sheets.join(' ')})`
            return { name, buffer: new TextEncoder().encode(source).buffer }
        }),
        { worker: false }
    )
    return ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeView: 'schematic',
        activeDocumentId: documents[0].source.fileName,
        documentModel: documents[0],
        documents: documents.map((documentModel) => ({
            id: documentModel.source.fileName,
            opening: 1,
            documentModel
        }))
    })
}

test('the project panel nests the actual links and keeps duplicate sibling filenames distinguishable', async () => {
    const html = await project({
        'archive/sub/start.kicad_sch': ['a/page.kicad_sch', 'b/page.kicad_sch'],
        'archive/sub/a/page.kicad_sch': ['detail.kicad_sch'],
        'archive/sub/b/page.kicad_sch': [],
        'archive/sub/a/detail.kicad_sch': []
    })
    assert.deepEqual(
        [...html.matchAll(/<strong>([^<]*)<\/strong>/gu)].map(
            (match) => match[1]
        ),
        [
            'start.kicad_sch',
            'a/page.kicad_sch',
            'detail.kicad_sch',
            'b/page.kicad_sch'
        ]
    )
    assert.match(html, /title="archive\/sub\/a\/detail\.kicad_sch"/u)
    assert.match(
        html,
        /detail\.kicad_sch<\/strong><\/button><\/li><\/ul><\/li><li>/u
    )
})

test('unlinked schematics keep the ordinary document rows', async () => {
    const html = await project({
        'dir/first.kicad_sch': ['absent.kicad_sch'],
        'dir/second.kicad_sch': []
    })
    assert.doesNotMatch(html, /viewer-sheet-tree|data-sheet-(?:toggle|path)/u)
    assert.match(html, /<strong>dir\/first\.kicad_sch<\/strong>/u)
    assert.match(html, /<strong>dir\/second\.kicad_sch<\/strong>/u)
})
