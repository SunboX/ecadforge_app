import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadKicadModelLibraryClient } from '../../src/core/ecad/EcadKicadModelLibraryClient.mjs'

const api =
    'https://gitlab.com/api/v4/projects/kicad%2Flibraries%2Fkicad-packages3D/repository/'
const folder = 'Package_Fake.3dshapes'
const step = 'ISO-10303-21;'
const wrl = '#VRML V2.0 utf8'

/**
 * Creates a synthetic versioned library reference.
 * @param {string} name File name.
 * @param {number} [major] Library major version.
 * @returns {object}
 */
function reference(name, major = 10) {
    return {
        modelPath: '${KICAD' + major + '_3DMODEL_DIR}/' + folder + '/' + name
    }
}

/**
 * Builds the expected repository files endpoint for one test asset.
 * @param {string} name File name.
 * @param {string} ref Revision.
 * @returns {string}
 */
function fileUrl(name, ref) {
    return (
        api +
        'files/' +
        folder +
        '%2F' +
        encodeURIComponent(name) +
        '/raw?ref=' +
        ref
    )
}

/**
 * Returns an unambiguous file miss.
 * @returns {Response}
 */
function missing() {
    return new Response('missing', { status: 404 })
}

test('library files use a single encoded path and the latest stable tag of the authored major', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url, options) => {
            requested.push({
                url,
                credentials: options.credentials,
                signal: options.signal
            })
            if (url.startsWith(api + 'tags?')) {
                return Response.json([
                    { name: '11.0.10' },
                    { name: '10.0.9' },
                    { name: '10.0.11-rc1' },
                    { name: '10.0.10.1' },
                    { name: '10.0.10' }
                ])
            }
            return new Response(step)
        }
    })
    const component = reference('Fake + #1?.step')
    const [model, duplicate] = await Promise.all([
        client.fetchComponentModel(component),
        client.fetchComponentModel(component)
    ])
    const raw =
        api +
        'files/Package_Fake.3dshapes%2FFake%20%2B%20%231%3F.step/raw?ref=10.0.10.1'
    assert.deepEqual(
        requested.map((entry) => entry.url),
        [api + 'tags?search=%5E10.&per_page=100&page=1', raw]
    )
    assert.ok(
        requested.every(
            (entry) =>
                entry.credentials === 'omit' &&
                entry.signal instanceof AbortSignal
        )
    )
    assert.equal(model.sourceUrl, raw)
    assert.equal(model.relativePath, component.modelPath)
    assert.equal(model.format, 'step')
    assert.equal(new TextDecoder().decode(model.bytes), step)
    assert.deepEqual(duplicate, model)
})

test('mixed library references retain their own STEP revisions and share per-major tag results', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            requested.push(url)
            if (url.startsWith(api + 'tags?')) {
                return Response.json([{ name: '9.0.7' }, { name: '10.0.4' }])
            }
            return new Response(step)
        }
    })

    const first = await client.fetchComponentModel(reference('Body.step', 9))
    const second = await client.fetchComponentModel(reference('Body.step', 10))
    const third = await client.fetchComponentModel(reference('Other.step', 9))
    assert.equal(first.sourceUrl, fileUrl('Body.step', '9.0.7'))
    assert.equal(second.sourceUrl, fileUrl('Body.step', '10.0.4'))
    assert.equal(third.sourceUrl, fileUrl('Other.step', '9.0.7'))
    assert.equal(requested.length, 5)
})

test('an original WRL in the last VRML release beats a same-name STEP on a newer release', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            if (url.startsWith(api + 'tags?')) {
                return Response.json([{ name: '9.0.1' }, { name: '10.0.2' }])
            }
            requested.push(url)
            if (url.includes('.step/')) {
                return new Response(step)
            }
            return url === fileUrl('Body.wrl', '9.0.1')
                ? new Response(wrl)
                : missing()
        }
    })
    const component = reference('Body.wrl')
    const model = await client.fetchComponentModel(component)
    assert.equal(model.name, 'Body.wrl')
    assert.equal(model.relativePath, component.modelPath)
    assert.equal(model.format, 'wrl')
    assert.deepEqual(requested, [
        fileUrl('Body.wrl', '10.0.2'),
        fileUrl('Body.wrl', '9.0.1')
    ])
})

test('the exact master filename beats any alternate format on a matching release', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            if (url.startsWith(api + 'tags?')) {
                return Response.json([{ name: '9.0.1' }])
            }
            requested.push(url)
            return url === fileUrl('Body.step', '9.0.1')
                ? missing()
                : new Response(step)
        }
    })
    const model = await client.fetchComponentModel(reference('Body.step', 9))
    assert.equal(model.sourceUrl, fileUrl('Body.step', 'master'))
    assert.deepEqual(requested, [
        fileUrl('Body.step', '9.0.1'),
        fileUrl('Body.step', 'master')
    ])
})

test('legacy library paths retain exact WRL and VRML and can fall back to same-name STEP on mirrors', async () => {
    const requested = []
    const baseUrl = 'https://models.example.invalid/'
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            requested.push(url)
            if (url.endsWith('Other.wrl')) {
                return missing()
            }
            return new Response(url.endsWith('.step') ? step : wrl)
        },
        baseUrl
    })
    const legacy = await client.fetchComponentModel({
        modelPath: '${KISYS3DMOD}\\' + folder + '\\Original.wrl'
    })
    const alias = await client.fetchComponentModel({
        modelPath: '$(KICAD6_3DMODEL_DIR)/' + folder + '/Legacy.vrml'
    })
    const fallback = await client.fetchComponentModel(reference('Other.wrl', 6))
    assert.equal(legacy.format, 'wrl')
    assert.equal(alias.format, 'wrl')
    assert.equal(fallback.format, 'step')
    assert.equal(fallback.relativePath, reference('Other.step', 6).modelPath)
    assert.deepEqual(requested, [
        baseUrl + folder + '/Original.wrl',
        baseUrl + folder + '/Legacy.vrml',
        baseUrl + folder + '/Other.wrl',
        baseUrl + folder + '/Other.step'
    ])
})

test('paginated trees score all same-folder blobs before choosing a near match and reuse the complete index', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        packageIndexRef: '9.0.1',
        fetcher: async (url) => {
            requested.push(url)
            if (url.startsWith(api + 'tree?')) {
                if (url.endsWith('page=1')) {
                    return Response.json(
                        [
                            { type: 'blob', name: 'Body_2.2.step' },
                            { type: 'tree', name: 'Body_2.01.step' },
                            { type: 'blob', name: '../Body_2.01.step' }
                        ],
                        { headers: { 'x-next-page': '2' } }
                    )
                }
                return Response.json([
                    { type: 'blob', name: 'Body_2.05.wrl' },
                    { type: 'blob', name: 'Body_2.05.step' }
                ])
            }
            return url === fileUrl('Body_2.05.step', '9.0.1')
                ? new Response(step)
                : missing()
        }
    })
    const model = await client.fetchComponentModel(reference('Body_2.0.wrl', 9))
    assert.equal(model.relativePath, reference('Body_2.05.step', 9).modelPath)
    assert.deepEqual(requested, [
        fileUrl('Body_2.0.wrl', '9.0.1'),
        fileUrl('Body_2.0.step', '9.0.1'),
        api + 'tree?path=' + folder + '&ref=9.0.1&per_page=100&page=1',
        api + 'tree?path=' + folder + '&ref=9.0.1&per_page=100&page=2',
        fileUrl('Body_2.05.step', '9.0.1')
    ])
    const next = await client.fetchComponentModel(
        reference('Body_2.01.step', 9)
    )
    assert.equal(next.name, model.name)
    assert.equal(
        requested.filter((url) => url.startsWith(api + 'tree?')).length,
        2
    )
})

test('custom raw and directory mirrors continue to support closely named package files', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        baseUrl: 'https://models.example.invalid',
        packageIndexBaseUrl: 'https://index.example.invalid',
        fetcher: async (url) => {
            requested.push(url)
            if (url.includes('index.example.invalid')) {
                return Response.json([{ name: 'Body_3.05.step' }])
            }
            return url.endsWith('Body_3.05.step')
                ? new Response(step)
                : missing()
        }
    })
    const result = await client.fetchComponentModel(reference('Body_3.0.wrl'))
    assert.equal(result.name, 'Body_3.05.step')
    assert.equal(
        requested[2],
        'https://index.example.invalid/' + folder + '?ref=master'
    )
    assert.equal(requested.length, 4)
})

test('only validated library paths can issue requests', async () => {
    let calls = 0
    const client = new EcadKicadModelLibraryClient({
        fetcher: async () => {
            calls += 1
            return missing()
        }
    })
    for (const modelPath of [
        'Body.step',
        '${KIPRJMOD}/Package/Body.step',
        '${KICAD9_3DMODEL_DIR)/Package/Body.step',
        '${KICAD9_3DMODEL_DIR}//host.test/Body.step',
        '${KICAD9_3DMODEL_DIR}/../Package/Body.step',
        '${KICAD9_3DMODEL_DIR}/Package/%2e%2e/Body.step',
        '${KICAD9_3DMODEL_DIR}/Package\\..\\Body.step',
        '${KICAD9_3DMODEL_DIR}/https://host.test/Body.step',
        '${KICAD9_3DMODEL_DIR}/Package/Body.txt'
    ]) {
        assert.equal(await client.fetchComponentModel({ modelPath }), null)
    }
    assert.equal(calls, 0)
})

test('tag outages can still resolve an exact master file and failed lookups are retried', async () => {
    let tags = 0
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            if (url.startsWith(api + 'tags?')) {
                tags += 1
                return tags === 1
                    ? new Response('', { status: 503 })
                    : Response.json([{ name: '10.0.1' }])
            }
            return new Response(step)
        }
    })
    const current = await client.fetchComponentModel(reference('Body.step'))
    const retry = await client.fetchComponentModel(reference('Other.step'))
    assert.equal(current.sourceUrl, fileUrl('Body.step', 'master'))
    assert.equal(retry.sourceUrl, fileUrl('Other.step', '10.0.1'))
})

test('an unresolved tag outage or rate-limited file does not trigger a guessed replacement', async () => {
    for (const failingEndpoint of ['tags', 'files']) {
        const requested = []
        const client = new EcadKicadModelLibraryClient({
            fetcher: async (url) => {
                requested.push(url)
                if (
                    url.startsWith(api + failingEndpoint + '/') ||
                    url.startsWith(api + failingEndpoint + '?')
                ) {
                    return new Response('', { status: 429 })
                }
                return url.startsWith(api + 'tags?')
                    ? Response.json([])
                    : missing()
            }
        })
        await assert.rejects(
            client.fetchComponentModel(reference('Body.step')),
            /429/u
        )
        assert.equal(requested.length, 2)
        assert.equal(requested[1], fileUrl('Body.step', 'master'))
    }
})

test('library timeouts cover response bodies and do not cache failed requests', async () => {
    let calls = 0
    const client = new EcadKicadModelLibraryClient({
        requestTimeoutMs: 20,
        packageIndexRef: 'master',
        fetcher: async (_url, { signal }) => {
            calls += 1
            if (calls > 1) {
                return new Response(step)
            }
            return {
                ok: true,
                arrayBuffer: () =>
                    new Promise((_resolve, reject) => {
                        signal.addEventListener('abort', () =>
                            reject(signal.reason)
                        )
                    })
            }
        }
    })
    const component = reference('Body.step')
    await assert.rejects(client.fetchComponentModel(component), {
        name: 'AbortError'
    })
    assert.equal((await client.fetchComponentModel(component)).format, 'step')
    assert.equal(calls, 2)
})

test('a missing tags endpoint permits only the original master file', async () => {
    const requested = []
    const client = new EcadKicadModelLibraryClient({
        fetcher: async (url) => {
            requested.push(url)
            return missing()
        }
    })
    await assert.rejects(
        client.fetchComponentModel(reference('Body.step')),
        /tags unavailable/u
    )
    assert.equal(requested.length, 2)
    assert.equal(requested[1], fileUrl('Body.step', 'master'))
})

test('a failed directory query is retried and an absent folder remains a clean miss', async () => {
    let calls = 0
    const client = new EcadKicadModelLibraryClient({
        packageIndexRef: 'master',
        fetcher: async (url) => {
            if (url.startsWith(api + 'tree?') && ++calls === 1) {
                return new Response('', { status: 503 })
            }
            return missing()
        }
    })
    const component = reference('Body.step')
    await assert.rejects(client.fetchComponentModel(component), /503/u)
    assert.equal(await client.fetchComponentModel(component), null)
    assert.equal(calls, 2)
})
