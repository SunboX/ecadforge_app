import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'
import { GitHubSourceLoader } from '../src/GitHubSourceLoader.mjs'
import { GitProjectStartup } from '../src/GitProjectStartup.mjs'

const project = 'https://github.com/example/design/blob/main/layout/a.kicad_pro'
const raw = 'https://raw.githubusercontent.com/example/design/main/layout/'

/**
 * Builds a viewer link with an explicit project and optional view choices.
 * @param {object} query Viewer parameters.
 * @returns {string} Full page address.
 */
function link(query) {
    return 'https://site.test/?' + new URLSearchParams(query)
}

test('a GitHub URL starts immediately and the view takes its source only once', async (t) => {
    const href = link({
        url: project,
        github: 'example/other/b.kicad_pro',
        view: '3d',
        document: 'a.kicad_pcb'
    })
    const entries = [{ name: 'a.kicad_pcb', buffer: new ArrayBuffer(4) }]
    const loadUrl = t.mock.fn(async () => ({ entries }))
    const loadGitHubPath = t.mock.fn()
    GitProjectStartup.prepare(href, { loadUrl, loadGitHubPath })
    GitProjectStartup.prepare(href, { loadUrl, loadGitHubPath })
    assert.equal(loadUrl.mock.callCount(), 1)
    assert.equal(loadGitHubPath.mock.callCount(), 0)
    assert.deepEqual(loadUrl.mock.calls[0].arguments, [
        project,
        { preferredDocument: 'a.kicad_pcb', preferredView: '3d' }
    ])

    const pending = GitProjectStartup.take(href)
    assert.ok(pending instanceof Promise)
    assert.equal(GitProjectStartup.take(href), null)
    const source = await pending
    assert.equal(source.shareUrl, project)
    assert.equal(source.entries, entries)
    assert.equal(loadUrl.mock.callCount(), 1)
})

test('GitHub path links keep the ref and preferred drawing', async (t) => {
    const path = 'example/design/layout/a.kicad_pro'
    const href = link({
        github: path,
        ref: 'release-2',
        view: 'schematic',
        document: 'a.kicad_sch'
    })
    const entries = []
    const loadGitHubPath = t.mock.fn(async () => ({ entries }))
    GitProjectStartup.prepare(href, { loadGitHubPath })
    assert.equal(loadGitHubPath.mock.callCount(), 1)
    assert.deepEqual(loadGitHubPath.mock.calls[0].arguments, [
        path,
        'release-2',
        { preferredDocument: 'a.kicad_sch', preferredView: 'schematic' }
    ])
    assert.equal((await GitProjectStartup.take(href)).entries, entries)
    assert.equal(GitProjectStartup.take(href), null)
})

test('a change to the full page address discards the prepared raw file', (t) => {
    const href = link({ url: raw + 'a.kicad_pcb', view: 'pcb' })
    const loadUrl = t.mock.fn(async () => ({ entries: [] }))
    GitProjectStartup.prepare(href, { loadUrl })
    assert.equal(loadUrl.mock.callCount(), 1)
    assert.equal(GitProjectStartup.take(href + '#different'), null)
    assert.equal(GitProjectStartup.take(href), null)
})

test('demos, other hosts and URLs with credentials start no project requests', (t) => {
    const loadUrl = t.mock.fn()
    const loadGitHubPath = t.mock.fn()
    for (const href of [
        link({}),
        link({ demo: 'kicad', url: project }),
        link({ url: project }).replace('/?', '/demo/kicad?'),
        link({
            url: 'https://gitlab.com/example/design/-/blob/main/a.kicad_pro'
        }),
        link({ url: project.replace('github.com', 'github.com.example.org') }),
        link({ url: project.replace('https:', 'http:') }),
        link({ url: 'blob:' + project }),
        link({ url: raw + 'a.kicad_pro?token=opaque' }),
        link({ url: project.replace('https://', 'https://name@') }),
        link({
            url: raw.replace('https://', 'https://name:pass@') + 'a.kicad_pcb'
        })
    ]) {
        GitProjectStartup.prepare(href, { loadUrl, loadGitHubPath })
        assert.equal(GitProjectStartup.take(href), null, href)
    }
    assert.equal(loadUrl.mock.callCount(), 0)
    assert.equal(loadGitHubPath.mock.callCount(), 0)
})

test('an early failure remains available for the normal error display', async (t) => {
    const href = link({ url: project })
    const error = new Error('Simulated download failure')
    const loadUrl = t.mock.fn(async () => {
        throw error
    })
    GitProjectStartup.prepare(href, { loadUrl })
    // An unobserved rejection would fail the test before the UI takes it.
    await setImmediate()
    await assert.rejects(
        GitProjectStartup.take(href),
        (reason) => reason === error
    )
    assert.equal(GitProjectStartup.take(href), null)
    assert.equal(loadUrl.mock.callCount(), 1)
})

test('a preferred KiCad board downloads before the UI takes the project', async () => {
    const href = link({ url: project, view: '3d', document: 'a.kicad_pcb' })
    const requests = []
    const loader = new GitHubSourceLoader({
        fetcher: async (url, options) => {
            requests.push([url, options?.redirect])
            if (url === raw + 'a.kicad_pro') return new Response('{}')
            if (url === raw + 'a.kicad_pcb') return new Response('(kicad_pcb)')
            if (url === raw + 'a.kicad_sch') return new Response('(kicad_sch)')
            throw new Error('Unexpected request')
        }
    })
    GitProjectStartup.prepare(href, loader)
    await setImmediate()
    const expected = [
        [raw + 'a.kicad_pro', 'error'],
        [raw + 'a.kicad_pcb', 'error'],
        [raw + 'a.kicad_sch', 'error']
    ]
    assert.deepEqual(requests, expected)

    const source = await GitProjectStartup.take(href)
    assert.equal(source.shareUrl, project)
    assert.deepEqual(
        source.entries.map((entry) => entry.name),
        ['a.kicad_pcb']
    )
    const deferred = await source.deferredSource
    assert.deepEqual(
        deferred.entries.map((entry) => entry.name),
        ['a.kicad_pro', 'a.kicad_sch']
    )
    assert.deepEqual(requests, expected)
    assert.equal(GitProjectStartup.take(href), null)
})
