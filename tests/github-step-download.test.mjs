import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { GitHubStepDownload } from '../src/GitHubStepDownload.mjs'
import { GitHubSourceLoader } from '../src/GitHubSourceLoader.mjs'

const api = 'https://api.github.com/repos/example/design'
const raw = 'https://raw.githubusercontent.com/example/design/rev/layout/'
const boardUrl = raw + 'unit.kicad_pcb'
const largeUrl = raw + 'parts/a%20b.stp'
const smallUrl = raw + 'parts/c.step'
const folderUrl = api + '/contents/layout/parts?ref=rev'
const sha = 'a1'.repeat(20)
const blobUrl = api + '/git/blobs/' + sha
const board = `(kicad_pcb
    (footprint "A" (property "Reference" "U1") (model "\${KIPRJMOD}/parts/a b.stp"))
    (footprint "B" (property "Reference" "U2") (model "parts/c.step"))
    (footprint "C" (property "Reference" "U3") (model "parts/a b.stp")))`
const footer = '\nEND-ISO-10303-21;\n'
const large =
    'ISO-10303-21;\n'.padEnd(2 * 1024 * 1024 - footer.length, ' ') + footer
const small = 'ISO-10303-21;' + footer
const listing = [
    {
        type: 'file',
        name: 'c.step',
        path: 'layout/parts/c.step',
        size: small.length,
        sha: 'b2'.repeat(20),
        download_url: smallUrl
    },
    {
        type: 'file',
        name: 'a b.stp',
        path: 'layout/parts/a b.stp',
        size: large.length,
        sha,
        download_url: largeUrl
    }
]

/**
 * Opens a synthetic board with two different models in one folder.
 * @param {Response} folder Contents API response.
 * @param {Response | Promise<Response>} [blob] Optional Git Blob response.
 * @returns {{ loading: Promise<object>, requests: Request[] }}
 */
function openBoard(folder, blob) {
    const requests = []
    const loader = new GitHubSourceLoader({
        /** @param {string} url Requested address. @param {RequestInit} [init] Fetch options. */
        async fetcher(url, init) {
            const request = new Request(url, init)
            requests.push(request)
            switch (request.url) {
                case boardUrl:
                    return new Response(board)
                case folderUrl:
                    return folder
                case blobUrl:
                    return blob ?? new Response(null, { status: 404 })
                case largeUrl:
                    return new Response(large)
                case smallUrl:
                    return new Response(small)
                default:
                    return new Response(null, { status: 404 })
            }
        }
    })
    return { loading: loader.loadUrl(boardUrl), requests }
}

/**
 * Checks that only the transport changed, including when a fallback was needed.
 * @param {object} result Loaded board and its companions.
 */
function checkModels(result) {
    assert.equal(result.modelReferences.length, 3)
    assert.deepEqual(
        result.assets.map((item) => item.source),
        [
            { uri: largeUrl, fileName: 'parts/a b.stp' },
            { uri: smallUrl, fileName: 'parts/c.step' }
        ]
    )
    assert.equal(result.assets[0].data.byteLength, large.length)
    assert.deepEqual(result.assets[0].data, new TextEncoder().encode(large))
    assert.deepEqual(result.assets[1].data, new TextEncoder().encode(small))
}

test('concurrent STEP files share one folder lookup and only the large model uses the raw Git Blob', async () => {
    let finish
    const body = new Promise((resolve) => (finish = resolve))
    const { loading, requests } = openBoard(Response.json(listing), body)
    await setImmediate()
    // The small model can finish while the large model is still in flight.
    const urls = requests.map((request) => request.url)
    finish(new Response(large))
    assert.deepEqual(urls.slice(0, 2), [boardUrl, folderUrl])
    assert.deepEqual(urls.slice(2).sort(), [blobUrl, smallUrl].sort())
    assert.ok(requests.every((request) => request.method === 'GET'))
    const blob = requests.find((request) => request.url === blobUrl)
    assert.equal(blob.headers.get('accept'), 'application/vnd.github.raw+json')
    for (const request of requests.filter(({ url }) => url.startsWith(api))) {
        assert.equal(request.credentials, 'omit')
        assert.equal(request.redirect, 'error')
    }
    checkModels(await loading)
    assert.equal(requests.length, 4)
})

test('an unavailable or exhausted GitHub API leaves direct STEP downloads working', async () => {
    for (const response of [
        new Response('invalid listing'),
        Response.json([{ ...listing[1], path: 'other/a b.stp' }]),
        Response.json([{ ...listing[1], sha: '../elsewhere' }]),
        new Response(null, { status: 403 }),
        new Response(null, { status: 429 }),
        Response.json(listing, { headers: { 'X-RateLimit-Remaining': '0' } })
    ]) {
        const { loading, requests } = openBoard(response)
        checkModels(await loading)
        assert.deepEqual(
            requests.map((request) => request.url).sort(),
            [boardUrl, folderUrl, largeUrl, smallUrl].sort()
        )
    }
})

test('a short Git Blob body is discarded and only that model falls back to its original URL', async () => {
    const { loading, requests } = openBoard(
        Response.json(listing),
        new Response(large.slice(0, -1))
    )
    checkModels(await loading)
    const urls = requests.map((request) => request.url)
    assert.deepEqual(
        [...urls].sort(),
        [boardUrl, folderUrl, blobUrl, largeUrl, smallUrl].sort()
    )
    assert.ok(urls.indexOf(blobUrl) < urls.indexOf(largeUrl))
})

test('a rate limit at the blob endpoint releases the model to the normal fetcher', async () => {
    for (const status of [403, 429]) {
        const { loading, requests } = openBoard(
            Response.json(listing),
            new Response(null, { status })
        )
        checkModels(await loading)
        assert.deepEqual(
            requests.map(({ url }) => url).sort(),
            [boardUrl, folderUrl, blobUrl, largeUrl, smallUrl].sort()
        )
    }
})

test('the last available API call serves one model and stops later lookups in this project', async () => {
    const requests = []
    const other = { ...listing[0], size: large.length }
    const downloader = new GitHubStepDownload(async (url) => {
        requests.push(url)
        if (url === folderUrl)
            return Response.json([listing[1], other], {
                headers: { 'X-RateLimit-Remaining': '1' }
            })
        return new Response(large, {
            headers: { 'X-RateLimit-Remaining': '0' }
        })
    })
    const [first, second] = await Promise.all([
        downloader.tryDownload(largeUrl),
        downloader.tryDownload(smallUrl)
    ])
    assert.equal(first.byteLength, large.length)
    assert.equal(second, null)
    assert.equal(await downloader.tryDownload(raw + 'next/another.step'), null)
    assert.deepEqual(requests, [folderUrl, blobUrl])
})

test('known metadata avoids a second listing and private or non-GitHub URLs skip the API', async () => {
    const requests = []
    const downloader = new GitHubStepDownload(async (url) => {
        requests.push(url)
        return new Response(large)
    })
    for (const url of [
        largeUrl + '?token=opaque',
        largeUrl.replace('raw.githubusercontent.com', 'other.example'),
        largeUrl.replace('/parts/', '/parts%2Fmore/')
    ]) {
        assert.equal(await downloader.tryDownload(url), null)
    }
    const body = await downloader.tryDownload(largeUrl, listing[1])
    assert.equal(body.byteLength, large.length)
    assert.deepEqual(requests, [blobUrl])
})
