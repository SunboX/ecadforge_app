import assert from 'node:assert/strict'
import test from 'node:test'
import { GitHubSourceLoader } from '../../src/GitHubSourceLoader.mjs'
import { GitHubParsePlan } from '../../src/GitHubParsePlan.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { DocumentViewCompatibility } from '../../src/DocumentViewCompatibility.mjs'
import { AppControllerDocumentSelection } from '../../src/AppControllerDocumentSelection.mjs'
import { KicadSheetNavigation } from '../../src/ui/KicadSheetNavigation.mjs'

const BASE = 'https://raw.githubusercontent.com/a/b/refs/heads/topic/'
const PROJECT = 'demo.kicad_pro'
const ROOT = 'demo.kicad_sch'

/** @param {...string} links File fields. @returns {string} Native test schematic. */
function sheet(...links) {
    return (
        '(kicad_sch (version 20250114) (paper "A4") (lib_symbols)' +
        links
            .map(
                (path, i) => ` (sheet (at 4 ${i * 12 + 6}) (size 7 11)
        (property "Sheetname" "Part ${i}")
        (property "${i % 2 ? 'Sheet file' : 'Sheetfile'}" ${JSON.stringify(path)}))`
            )
            .join('') +
        ')'
    )
}

/** @param {object} files Responses by absolute URL. @returns {object} Loader with a request log. */
function host(files) {
    const requests = []
    const loader = new GitHubSourceLoader({
        /** @param {string} url Requested URL. @param {object} init Fetch options. @returns {Promise<Response>} Response. */
        async fetcher(url, init) {
            requests.push({ url, redirect: init?.redirect })
            if (files[url] === false) throw new Error('unavailable')
            return files[url]
                ? new Response(files[url])
                : new Response('', { status: 404 })
        }
    })
    return { loader, requests }
}

test('a project link keeps the complete sheet hierarchy available on the first frame and defers the board', async () => {
    const base = BASE + 'dir/'
    const left = 'a/leaf.kicad_sch'
    const right = 'b/leaf.kicad_sch'
    const shared = 'shared page.kicad_sch'
    const files = {
        [base + PROJECT]: '{}',
        [base + ROOT]: sheet(
            left,
            right,
            './' + left,
            'lost.kicad_sch',
            'unreadable.kicad_sch'
        ),
        [base + left]: sheet('../' + shared),
        [base + right]: sheet('${KIPRJMOD}/' + shared),
        [base + 'shared%20page.kicad_sch']: sheet('a/leaf.kicad_sch'),
        [base + 'unreadable.kicad_sch']: false,
        [base + 'demo.kicad_pcb']: '(kicad_pcb)'
    }
    for (const preferredDocument of [ROOT, right]) {
        const { loader, requests } = host(files)
        const source = await loader.loadUrl(base + PROJECT, {
            preferredDocument,
            preferredView: 'schematic'
        })
        const plan = GitHubParsePlan.build(source.entries, preferredDocument)
        assert.equal(plan.initialEntries[1].name, preferredDocument)
        assert.deepEqual(
            plan.initialEntries.map((e) => e.name).sort(),
            [PROJECT, ROOT, left, right, shared].sort()
        )
        assert.equal(plan.prioritized, false)
        assert.deepEqual(
            (await source.deferredSource).entries.map((e) => e.name),
            [PROJECT, 'demo.kicad_pcb']
        )
        assert.deepEqual(
            requests.map((r) => r.url).sort(),
            [...Object.keys(files), base + 'lost.kicad_sch'].sort()
        )
        assert.ok(requests.every((r) => r.redirect === 'error'))
    }
})

test('a standalone sheet uses structural fields and stays at the selected revision', async () => {
    const valid = 'sub/part.kicad_sch'
    const root =
        sheet(
            '../../escape.kicad_sch',
            'file:///x.kicad_sch',
            'https://outside.invalid/x.kicad_sch',
            '//outside.invalid/x.kicad_sch',
            'C:\\x.kicad_sch',
            '%2e%2e/bad.kicad_sch',
            '/x.kicad_sch',
            '${HOME}/x.kicad_sch',
            'x.kicad_pcb',
            'x?y.kicad_sch',
            'x#y.kicad_sch',
            'sub\\part.kicad_sch'
        ).slice(0, -1) +
        ' (symbol (property "Sheetfile" "bad.kicad_sch")) (text "Sheetfile") )'
    const { loader, requests } = host({
        [BASE + 'dir/' + ROOT]: root,
        [BASE + 'dir/' + valid]: sheet('../' + ROOT, '../../common.kicad_sch'),
        [BASE + 'common.kicad_sch']: sheet()
    })
    const source = await loader.loadUrl(BASE + 'dir/' + ROOT)
    const paths = ['dir/' + ROOT, 'dir/' + valid, 'common.kicad_sch']
    assert.deepEqual(
        source.entries.map((e) => e.name),
        paths
    )
    assert.deepEqual(
        requests.map((r) => r.url),
        paths.map((path) => BASE + path)
    )
    assert.ok(requests.slice(1).every((r) => r.redirect === 'error'))
})

test('GitLab keeps the encoded ref and discovers nested sheets even when the board opens first', async () => {
    const url =
        'https://gitlab.com/group/sub/repo/-/blob/release%2Fnext/f/' + PROJECT
    /** @param {string} name File path. @returns {string} API file URL. */
    const raw = (name) =>
        'https://gitlab.com/api/v4/projects/group%2Fsub%2Frepo/repository/files/' +
        encodeURIComponent('f/' + name) +
        '/raw?ref=release%2Fnext'
    const overview = 'top/main.kicad_sch'
    const other = 'second.kicad_sch'
    const leaf = 'top/a b.kicad_sch'
    const files = {
        [raw(PROJECT)]: JSON.stringify({
            schematic: {
                top_level_sheets: [{ filename: overview }, { filename: other }]
            }
        }),
        [raw(overview)]: sheet('a b.kicad_sch'),
        [raw(other)]: sheet(leaf),
        [raw(leaf)]: sheet('../' + other),
        [raw('demo.kicad_pcb')]: '(kicad_pcb)'
    }
    const { loader, requests } = host(files)
    const source = await loader.loadUrl(url, { preferredView: 'pcb' })
    const later = await source.deferredSource
    assert.deepEqual(
        later.entries.map((e) => e.name),
        [PROJECT, overview, other, leaf]
    )
    assert.deepEqual(
        requests.map((r) => r.url).sort(),
        Object.keys(files).sort()
    )
})

test('a root wins over nested children and a valid empty leaf can be selected', async () => {
    const files = {
        'sub/blank.kicad_sch': sheet(),
        [ROOT]: sheet('sub/blank.kicad_sch')
    }
    const parsed = await EcadParserService.parseEntries(
        Object.entries(files).map(([name, value]) => ({
            name,
            buffer: new TextEncoder().encode(value).buffer
        })),
        { worker: false }
    )
    const documents = parsed.documents.map((documentModel) => ({
        documentModel,
        id: EcadDocumentType.fileName(documentModel)
    }))
    assert.equal(documents.length, 2)
    for (const { documentModel } of documents) {
        assert.ok(
            DocumentViewCompatibility.supportsView(documentModel, 'schematic')
        )
    }
    const activeDocumentId =
        AppControllerDocumentSelection.resolveLoadedDocumentId(
            documents,
            'schematic',
            { adoptPreferredView: true }
        )
    assert.equal(activeDocumentId, ROOT)
    const snapshot = { documents, activeDocumentId, activeView: 'schematic' }
    const id = KicadSheetNavigation.documentId(snapshot, 'sub/blank.kicad_sch')
    assert.equal(
        AppControllerDocumentSelection.buildCompatibleDocumentPatch(
            id,
            snapshot
        ).activeDocumentId,
        'sub/blank.kicad_sch'
    )
})

test('a deferred hierarchy that reaches a sibling directory keeps the project path for anchored sheet links', async () => {
    const base = BASE + 'dir/'
    const leaf = 'leaf.kicad_sch'
    const { loader } = host({
        [base + PROJECT]: '{}',
        [base + ROOT]: sheet('../shared.kicad_sch'),
        [BASE + 'shared.kicad_sch']: sheet('${KIPRJMOD}/' + leaf),
        [base + leaf]: sheet(),
        [base + 'demo.kicad_pcb']: '(kicad_pcb)'
    })
    const source = await loader.loadUrl(base + PROJECT, {
        preferredView: 'pcb'
    })
    assert.deepEqual(
        source.entries.map((e) => e.name),
        [PROJECT, 'demo.kicad_pcb']
    )
    const { entries } = await source.deferredSource
    assert.deepEqual(
        entries.map((e) => e.name),
        ['dir/' + PROJECT, 'dir/' + ROOT, 'shared.kicad_sch', 'dir/' + leaf]
    )
    const parsed = await EcadParserService.parseEntries(entries, {
        worker: false
    })
    const documents = parsed.documents.map((documentModel) => ({
        documentModel,
        id: EcadDocumentType.fileName(documentModel)
    }))
    assert.equal(
        KicadSheetNavigation.documentId(
            {
                documents,
                activeView: 'schematic',
                activeDocumentId: 'shared.kicad_sch'
            },
            '${KIPRJMOD}/' + leaf
        ),
        'dir/' + leaf
    )
})

test('linked filenames differing in case survive a deep link to the root', async () => {
    const { loader } = host({
        [BASE + ROOT]: sheet('A.kicad_sch', 'a.kicad_sch'),
        [BASE + 'A.kicad_sch']: sheet(),
        [BASE + 'a.kicad_sch']: sheet()
    })
    const source = await loader.loadUrl(BASE + ROOT)
    const plan = GitHubParsePlan.build(source.entries, ROOT)
    assert.deepEqual(
        plan.initialEntries.map((e) => e.name),
        [ROOT, 'A.kicad_sch', 'a.kicad_sch']
    )
})

test('declared roots and recursive links share the Git request limit', async () => {
    let count = 0,
        pending = 0,
        peak = 0
    const loader = new GitHubSourceLoader({
        /** @param {string} url Requested file. @returns {Promise<Response>} Project or linked sheet. */
        async fetcher(url) {
            if (url.endsWith(PROJECT))
                return Response.json({
                    schematic: {
                        top_level_sheets: Array.from(
                            { length: 510 },
                            (_, i) => ({ filename: i + '.kicad_sch' })
                        )
                    }
                })
            if (url.endsWith('.kicad_pcb'))
                return new Response('', { status: 404 })
            count++
            peak = Math.max(peak, ++pending)
            await Promise.resolve()
            pending--
            return new Response(sheet('nested/' + count + '.kicad_sch'))
        }
    })
    await loader.loadUrl(BASE + PROJECT)
    assert.equal(count, 512)
    assert.ok(peak <= 6)
})

test('the sheet tree preserves shared paths, cuts loops and isolates openings even when children load first', async () => {
    const a = 'a.kicad_sch'
    const b = 'b.kicad_sch'
    const c = 'c.kicad_sch'
    const { documents } = await EcadParserService.parseEntries(
        [
            [a, sheet(b)],
            [b, sheet(a)],
            [c, sheet(b)],
            [ROOT, sheet(a, c, a)]
        ].map(([name, text]) => ({
            name,
            buffer: new TextEncoder().encode(text).buffer
        })),
        { worker: false }
    )
    const entries = documents.map((documentModel) => ({
        id: EcadDocumentType.fileName(documentModel),
        opening: 2,
        documentModel
    }))
    entries.push({
        ...entries.find(({ id }) => id === b),
        id: 'old',
        opening: 1
    })
    const roots = KicadSheetNavigation.tree({ activeDocumentId: b }, entries, [
        ROOT,
        c,
        b
    ])
    assert.deepEqual(
        roots.map((node) => node.entry.id),
        [ROOT, 'old']
    )
    assert.deepEqual(
        roots[0].children.map((node) => node.entry.id),
        [a, c]
    )
    const [left, right] = roots[0].children
    assert.deepEqual(left.children[0].path, [ROOT, a, b])
    assert.equal(left.children[0].selected, false)
    assert.equal(left.children[0].children.length, 0)
    assert.equal(right.children[0].selected, true)
    assert.deepEqual(right.children[0].path, [ROOT, c, b])
    assert.deepEqual(right.children[0].children[0].path, [ROOT, c, b, a])
    assert.equal(roots[1].children.length, 0)
    const cycle = entries.filter(({ id }) => id === a || id === b)
    const [start] = KicadSheetNavigation.tree(
        { activeDocumentId: cycle[1].id },
        cycle
    )
    assert.equal(start.children[0].selected, true)
    assert.equal(start.children[0].children.length, 0)
})
