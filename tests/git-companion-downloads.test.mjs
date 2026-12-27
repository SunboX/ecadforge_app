import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'
import { GitHubSourceLoader } from '../src/GitHubSourceLoader.mjs'
import { GitHubCompanionAssetLoader } from '../src/GitHubCompanionAssetLoader.mjs'

const base = 'https://raw.githubusercontent.com/example/design/main/layout/'

/**
 * Holds each request until the test supplies a response.
 * @returns {{ fetcher: Function, pending: Map<string, Function>, requests: string[] }}
 */
function holdDownloads() {
    const pending = new Map()
    const requests = []
    return {
        requests,
        pending,
        fetcher: async (url) => {
            requests.push(url)
            try {
                return await new Promise((resolve) => pending.set(url, resolve))
            } finally {
                pending.delete(url)
            }
        }
    }
}

test('a preferred board loads models during sibling downloads and keeps every placement', async () => {
    const { fetcher, requests, pending } = holdDownloads()
    const folder =
        'https://api.github.com/repos/example/design/contents/layout/parts?ref=main'
    const loader = new GitHubSourceLoader({
        fetcher: async (url) => {
            if (url === base + 'a.kicad_pro') return new Response('{}')
            if (url === base + 'a.kicad_pcb') {
                return new Response(
                    '(kicad_pcb' +
                        ' (footprint "A" (property "Reference" "U1") (model "${KIPRJMOD}/parts/a b.stp"))' +
                        ' (footprint "B" (property "Reference" "U2") (model "parts/A B.stp"))' +
                        ' (footprint "C" (property "Reference" "U3") (model "parts/b.step")))'
                )
            }
            return fetcher(url)
        }
    })
    const first = await loader.loadUrl(base + 'a.kicad_pro', {
        preferredDocument: 'a.kicad_pcb'
    })
    const sheet = base + 'a.kicad_sch'
    const a = base + 'parts/a%20b.stp'
    const b = base + 'parts/b.step'
    assert.deepEqual(first.assets, [])
    assert.deepEqual(
        first.modelReferences.map((ref) => ref.designator),
        ['U1', 'U2', 'U3']
    )
    assert.deepEqual([...pending.keys()].sort(), [folder, sheet])
    pending.get(folder)(Response.json([]))
    await setImmediate()
    assert.deepEqual([...pending.keys()].sort(), [sheet, a, b])
    // The parser may already have taken ownership of the original board.
    structuredClone(first.entries[0].buffer, {
        transfer: [first.entries[0].buffer]
    })
    pending.get(b)(new Response('b'))
    pending.get(sheet)(new Response('(kicad_sch)'))
    await setImmediate()
    pending.get(a)(new Response('a'))
    const deferred = await first.deferredSource
    assert.deepEqual(requests.sort(), [folder, sheet, a, b])
    assert.deepEqual(deferred.modelReferences, first.modelReferences)
    assert.deepEqual(
        deferred.assets.map((item) => item.name),
        ['a b.stp', 'b.step']
    )
})

test('a GitLab schematic opens while its board and optional model listing are both pending', async () => {
    const { fetcher, pending, requests } = holdDownloads()
    const prefix = 'https://gitlab.com/api/v4/projects/a%2Fb/repository/'
    const folder = prefix + 'tree?path=3D+Bodies&ref=main&per_page=100'
    const board = prefix + 'files/m.PcbDoc/raw?ref=main'
    const loader = new GitHubSourceLoader({
        /** @param {string} url GitLab API address. */
        async fetcher(url) {
            if (url === prefix + 'tree?ref=main&per_page=100') {
                return Response.json([
                    { type: 'blob', path: 'm.PrjPcb', name: 'm.PrjPcb' },
                    { type: 'tree', path: '3D Bodies', name: '3D Bodies' }
                ])
            }
            if (url.endsWith('m.PrjPcb/raw?ref=main')) {
                return new Response(
                    'DocumentPath=m.PcbDoc\nDocumentPath=m.SchDoc'
                )
            }
            if (url.endsWith('m.SchDoc/raw?ref=main'))
                return new Response('sheet')
            return fetcher(url)
        }
    })
    const loading = loader.loadUrl('https://gitlab.com/a/b/-/tree/main', {
        preferredView: 'schematic'
    })
    await setImmediate()
    assert.deepEqual([...pending.keys()].sort(), [board, folder].sort())
    const first = await loading
    assert.deepEqual(
        first.entries.map(({ name }) => name),
        ['m.PrjPcb', 'm.SchDoc']
    )
    pending.get(board)(new Response('board'))
    pending.get(folder)(Response.json([]))
    const rest = await first.deferredSource
    assert.deepEqual(
        rest.entries.map(({ name }) => name),
        ['m.PrjPcb', 'm.PcbDoc']
    )
    assert.equal(requests.length, 2)
})

test('companions refill three slots independently and retain discovery order through missing files', async () => {
    const { fetcher, pending, requests } = holdDownloads()
    const paths = ['a.stp', 'b.stp', 'c.stp', 'd.stp', 'e.stp']
    const files = paths.map((relativePath) => ({
        relativePath,
        rawUrl: base + relativePath,
        format: 'step'
    }))
    const result = GitHubCompanionAssetLoader.loadAssetFiles(
        files.slice(0, 3),
        async (url) => (await fetcher(url)).arrayBuffer(),
        Promise.resolve([
            { ...files[0], relativePath: 'A.stp' },
            ...files.slice(3)
        ])
    )
    await setImmediate()
    assert.deepEqual(
        requests,
        paths.slice(0, 3).map((path) => base + path)
    )
    pending.get(base + 'b.stp')(new Response('b'))
    await setImmediate()
    assert.equal(pending.size, 3)
    assert.ok(pending.has(base + 'd.stp'))
    pending.get(base + 'c.stp')({
        arrayBuffer: async () => {
            throw new Error('transfer interrupted')
        }
    })
    await setImmediate()
    assert.equal(pending.size, 3)
    assert.ok(pending.has(base + 'e.stp'))
    for (const path of ['e.stp', 'd.stp', 'a.stp']) {
        pending.get(base + path)(new Response(path[0]))
    }
    const assets = await result
    assert.deepEqual(
        requests,
        paths.map((path) => base + path)
    )
    assert.deepEqual(
        assets.map((item) => item.relativePath),
        ['a.stp', 'b.stp', 'd.stp', 'e.stp']
    )
    assert.deepEqual(
        assets.map((item) => new TextDecoder().decode(item.data)),
        ['a', 'b', 'd', 'e']
    )
})
