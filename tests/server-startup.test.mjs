import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
import test from 'node:test'
import { ServerProcess } from './helpers/ServerProcess.mjs'

/**
 * Starts a fake source service for component-source proxy tests.
 * @param {import('node:test').TestContext} t Test context.
 * @returns {Promise<string>}
 */
async function startFakeComponentSource(t) {
    const upstream = createHttpServer((req, res) => {
        const requestUrl = new URL(req.url || '/', 'http://127.0.0.1')
        if (requestUrl.pathname === '/search') {
            res.setHeader('Content-Type', 'application/json')
            res.end(
                JSON.stringify({
                    result: [
                        {
                            display_title: 'Fake connector',
                            product_code: 'C2040',
                            attributes: {
                                '3D Model': 'seed-model'
                            }
                        }
                    ]
                })
            )
            return
        }

        if (requestUrl.pathname === '/components/seed-model') {
            res.setHeader('Content-Type', 'application/json')
            res.end(
                JSON.stringify({
                    code: 0,
                    result: {
                        '3d_model_uuid': 'resolved-model'
                    }
                })
            )
            return
        }

        if (requestUrl.pathname === '/models/resolved-model') {
            res.setHeader('Content-Type', 'model/step')
            res.end('ISO-10303-21;')
            return
        }

        res.statusCode = 404
        res.end('Not Found')
    })

    await new Promise((resolve, reject) => {
        upstream.once('error', reject)
        upstream.listen(0, '127.0.0.1', resolve)
    })
    t.after(async () => {
        await new Promise((resolve) => upstream.close(resolve))
    })

    const address = upstream.address()
    assert.ok(address && typeof address !== 'string')
    return 'http://127.0.0.1:' + String(address.port)
}

/**
 * Verifies the browser server entrypoint boots and answers under the address
 * that it states, here with a port that the system picks.
 */
test('server entrypoint starts listening and states its address', async (t) => {
    const server = await ServerProcess.startApp(t)
    assert.match(server.address, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/)

    const supportGuide = await server.fetch('/llms.txt')
    assert.equal(supportGuide.status, 200)
    assert.match(supportGuide.headers.get('content-type'), /^text\/plain/)
    assert.equal(
        await supportGuide.text(),
        await readFile(new URL('../src/llms.txt', import.meta.url), 'utf8')
    )
})

/**
 * Verifies a port in use ends the start with an error. A server that claims to
 * listen all the same leaves the browser without an answer, or with one of the
 * other program.
 */
test('server reports a configured port that is in use', async (t) => {
    for (const [host, name] of [
        ['127.0.0.1', '127.0.0.1'],
        // Without an address the server listens on all of the computer.
        ['', 'localhost']
    ]) {
        const first = await ServerProcess.startApp(t, { ECAD_FORGE_HOST: host })
        const { hostname, port } = new URL(first.address)
        assert.equal(hostname, name)

        await assert.rejects(
            ServerProcess.startApp(t, { ECAD_FORGE_HOST: host, PORT: port }),
            (error) => {
                assert.match(error.message, /ended before listening \(code=1,/)
                assert.match(
                    error.message,
                    new RegExp('could not start: .*EADDRINUSE.*:' + port)
                )
                assert.doesNotMatch(error.message, /Server listening/)
                return true
            }
        )
    }
})

/**
 * Verifies frontend modules are served with no-store cache headers so browser
 * reloads do not keep stale parser worker code after local edits.
 */
test('server serves static app modules with no-store cache headers', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch('/main.mjs')

    assert.equal(response.ok, true)
    assert.match(
        String(response.headers.get('cache-control') || ''),
        /no-store/i
    )
})

/**
 * Verifies the server exposes vendored Three.js browser modules with the same
 * no-store policy used by the app source.
 */
test('server serves browser vendor modules with no-store cache headers', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch('/vendor/three/build/three.module.js')

    assert.equal(response.ok, true)
    assert.match(
        String(response.headers.get('cache-control') || ''),
        /no-store/i
    )
})

/**
 * Verifies the local server exposes raw node_modules browser dependencies so
 * localhost matches the static FTP deployment shape.
 */
test('server serves browser node_modules modules with no-store cache headers', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/node_modules/three/examples/jsm/controls/OrbitControls.js'
    )

    assert.equal(response.ok, true)
    assert.match(
        String(response.headers.get('cache-control') || ''),
        /no-store/i
    )
})

/**
 * Verifies transitive JavaScript modules served from node_modules are usable
 * inside module workers, where the page import map is not available.
 */
test('server rewrites browser node_modules JavaScript module imports', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/node_modules/polygon-clipping/dist/polygon-clipping.esm.js?v=worker-route-test'
    )
    const source = await response.text()

    assert.equal(response.ok, true)
    assert.match(
        String(response.headers.get('content-type') || ''),
        /^text\/javascript\b/i
    )
    assert.doesNotMatch(source, /from ['"]splaytree['"]/)
    assert.doesNotMatch(source, /from ['"]robust-predicates['"]/)
    assert.ok(
        source.includes(
            '/node_modules/splaytree/dist/splaytree.js?v=worker-route-test'
        )
    )
    assert.ok(
        source.includes(
            '/node_modules/robust-predicates/index.js?v=worker-route-test'
        )
    )
})

/**
 * The Altium and KiCad parsers use browser modules for ZIP and Zstandard.
 */
test('server serves the compression modules with no-store cache headers', async (t) => {
    const server = await ServerProcess.startApp(t)
    const html = await (await server.fetch('/')).text()
    const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)
    const { imports } = JSON.parse(map[1])
    for (const [name, file, symbol] of [
        ['fflate', 'esm/browser.js', 'unzipSync'],
        ['fzstd', 'esm/index.mjs', 'decompress']
    ]) {
        assert.equal(imports[name], '/node_modules/' + name + '/' + file)
        const response = await server.fetch(imports[name])
        assert.equal(response.ok, true)
        assert.match(response.headers.get('content-type'), /javascript/i)
        assert.match(response.headers.get('cache-control'), /no-store/i)
        assert.ok((await response.text()).includes(symbol))
    }
})

/**
 * Verifies Three.js addon loader modules are rewritten for direct browser use
 * instead of retaining bare package imports.
 */
test('server rewrites browser vendor addon modules away from bare three imports', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/vendor/three/examples/jsm/loaders/VRMLLoader.js'
    )
    const source = await response.text()

    assert.equal(response.ok, true)
    assert.doesNotMatch(source, /from 'three'/)
    assert.match(
        source,
        /from ['"]\/vendor\/three\/build\/three\.module\.js(?:\?v=[^'"]+)?['"]/
    )
})

/**
 * Verifies the served Three.js core module graph keeps the requested app
 * version on its internal relative imports so browser ESM caches cannot mix
 * fresh app code with stale Three internals.
 */
test('server rewrites Three.js build module relative imports with the current version key', async (t) => {
    const packageRaw = await readFile(
        new URL('../package.json', import.meta.url),
        'utf8'
    )
    const pkg = JSON.parse(packageRaw)
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/vendor/three/build/three.module.js?v=' +
            encodeURIComponent(String(pkg.version))
    )
    const source = await response.text()

    assert.equal(response.ok, true)
    assert.match(
        source,
        new RegExp(
            'from [\'"]\\./three\\.core\\.js\\?v=' + pkg.version + '[\'"]'
        )
    )
})

/**
 * Verifies browser-served Altium Toolkit parser modules are rewritten so
 * worker module graphs do not depend on the page import map.
 */
test('server rewrites browser Altium Toolkit parser module bare imports', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/node_modules/altium-toolkit/src/core/altium/PcbEmbeddedModelExtractor.mjs'
    )
    const source = await response.text()

    assert.equal(response.ok, true)
    assert.doesNotMatch(source, /node:zlib/)
    assert.doesNotMatch(source, /from ['"]fflate['"]/)
    assert.match(
        source,
        /from ['"]\/node_modules\/fflate\/esm\/browser\.js(?:\?v=[^'"]+)?['"]/
    )
    assert.match(
        String(response.headers.get('cache-control') || ''),
        /no-store/i
    )
})

/**
 * Verifies browser-served Scene3D viewer modules are rewritten so package
 * source copied from the sibling library can run under static browser paths.
 */
test('server rewrites browser Scene3D viewer module bare imports', async (t) => {
    const server = await ServerProcess.startApp(t)

    const response = await server.fetch(
        '/node_modules/pcb-scene3d-viewer/src/PcbScene3dCircuitJsonAdapter.mjs'
    )
    const source = await response.text()

    assert.equal(response.ok, true)
    assert.doesNotMatch(source, /from ['"]circuitjson-toolkit['"]/)
    assert.match(
        source,
        /from ['"]\/node_modules\/circuitjson-toolkit\/src\/index\.mjs(?:\?v=[^'"]+)?['"]/
    )
    assert.match(
        String(response.headers.get('cache-control') || ''),
        /no-store/i
    )
})

/**
 * Verifies the STEP importer reaches the browser as the plain modules of its
 * package, and that the browser can keep them until they change.
 */
test('server delivers the STEP importer as the plain modules of its package', async (t) => {
    const server = await ServerProcess.startApp(t)

    const folder = '/node_modules/trislate/'
    for (const file of ['src/index.mjs', 'src/browser/import-worker.mjs']) {
        const response = await server.fetch(
            folder + file + '?v=worker-route-test'
        )
        const entityTag = response.headers.get('etag')

        assert.equal(response.status, 200, file)
        assert.match(
            String(response.headers.get('content-type')),
            /^(?:text|application)\/javascript\b/,
            file
        )
        assert.equal(
            await response.text(),
            await readFile(
                new URL('../node_modules/trislate/' + file, import.meta.url),
                'utf8'
            ),
            file
        )
        assert.equal(response.headers.get('cache-control'), 'no-cache', file)
        // A browser that asks again sends no `no-cache`, which fetch would add here.
        const second = await server.fetch(folder + file, {
            headers: {
                'Cache-Control': 'max-age=0',
                'If-None-Match': String(entityTag)
            }
        })
        assert.equal(second.status, 304, file)
    }
    const missing = await server.fetch(folder + 'src/missing.mjs')
    assert.equal(missing.status, 404)
})

/**
 * Verifies the server rewrites frontend entrypoints and module imports with
 * the current app version so browser ESM graphs cannot keep stale parser code.
 */
test('server serves versioned HTML and module imports', async (t) => {
    const packageRaw = await readFile(
        new URL('../package.json', import.meta.url),
        'utf8'
    )
    const pkg = JSON.parse(packageRaw)
    const server = await ServerProcess.startApp(t)

    const appMetaResponse = await server.fetch('/api/app-meta')
    const appMeta = await appMetaResponse.json()
    const versionSuffix = '?v=' + String(appMeta.version)
    const indexResponse = await server.fetch('/')
    const indexHtml = await indexResponse.text()
    const mainResponse = await server.fetch('/main.mjs' + versionSuffix)
    const mainSource = await mainResponse.text()
    const workerResponse = await server.fetch(
        '/workers/ecad-parser.worker.mjs' + versionSuffix
    )
    const workerSource = await workerResponse.text()
    const parserServiceResponse = await server.fetch(
        '/core/ecad/EcadParserService.mjs' + versionSuffix
    )
    const parserServiceSource = await parserServiceResponse.text()
    const sceneWorkerResponse = await server.fetch(
        '/workers/pcb-scene3d.worker.mjs' + versionSuffix
    )
    const sceneWorkerSource = await sceneWorkerResponse.text()

    assert.equal(appMeta.version, pkg.version)
    assert.equal(indexResponse.ok, true)
    assert.match(indexHtml, new RegExp('/style\\.css\\?v=' + appMeta.version))
    assert.match(indexHtml, new RegExp('/main\\.mjs\\?v=' + appMeta.version))
    const originTrial =
        /http-equiv="origin-trial"\s+content="([A-Za-z0-9+/=]+)"/
    const configuredHtml = await readFile(
        new URL('../src/index.html', import.meta.url),
        'utf8'
    )
    assert.match(indexHtml, originTrial)
    assert.equal(
        indexHtml.match(originTrial)[1],
        configuredHtml.match(originTrial)?.[1]
    )
    assert.equal(
        String(indexResponse.headers.get('origin-agent-cluster') || ''),
        '?1'
    )
    assert.match(
        String(indexResponse.headers.get('permissions-policy') || ''),
        /tools=\(self\)/
    )

    assert.equal(mainResponse.ok, true)
    assert.match(
        mainSource,
        new RegExp('\\./AppController\\.mjs\\?v=' + appMeta.version)
    )
    assert.match(
        mainSource,
        new RegExp('\\./WorkerUrlBuilder\\.mjs\\?v=' + appMeta.version)
    )

    assert.equal(workerResponse.ok, true)
    assert.doesNotMatch(
        workerSource,
        /from ['"]\.\.\/core\/ecad\/EcadParserService\.mjs['"]/
    )
    assert.match(
        workerSource,
        /from ['"]\.\.\/core\/ecad\/EcadParserService\.mjs\?v=/
    )

    assert.equal(parserServiceResponse.ok, true)
    assert.doesNotMatch(parserServiceSource, /from ['"]circuitjson-toolkit['"]/)
    assert.doesNotMatch(
        parserServiceSource,
        /from ['"]gerber-toolkit\/parser['"]/
    )
    assert.match(
        parserServiceSource,
        /from ['"]\/node_modules\/circuitjson-toolkit\/src\/parser\.mjs\?v=/
    )
    assert.match(
        parserServiceSource,
        /from ['"]\/node_modules\/gerber-toolkit\/src\/parser\.mjs\?v=/
    )

    assert.equal(sceneWorkerResponse.ok, true)
    assert.doesNotMatch(
        sceneWorkerSource,
        /from ['"]altium-toolkit\/scene3d['"]/
    )
    assert.match(
        sceneWorkerSource,
        /from ['"]\.\.\/core\/ecad\/EcadScene3dService\.mjs\?v=/
    )
})

/**
 * Verifies the same-origin component-source proxy exposes search, detail, and
 * model bytes without requiring the browser to call the upstream search API.
 */
test('server proxies component source search and STEP downloads', async (t) => {
    const upstreamBaseUrl = await startFakeComponentSource(t)
    const server = await ServerProcess.startApp(t, {
        ECAD_FORGE_EASYEDA_SEARCH_API: upstreamBaseUrl + '/search',
        ECAD_FORGE_EASYEDA_COMPONENT_API: upstreamBaseUrl + '/components/',
        ECAD_FORGE_EASYEDA_STEP_API: upstreamBaseUrl + '/models/'
    })

    const searchResponse = await server.fetch(
        '/api/component-source/search?q=C2040&limit=1'
    )
    const searchPayload = await searchResponse.json()
    const componentResponse = await server.fetch(
        '/api/component-source/components/seed-model'
    )
    const componentPayload = await componentResponse.json()
    const modelResponse = await server.fetch(
        '/api/component-source/models/resolved-model.step'
    )
    const modelText = await modelResponse.text()

    assert.equal(searchResponse.ok, true)
    assert.equal(searchPayload.results[0].id, 'seed-model')
    assert.equal(searchPayload.results[0].name, 'Fake connector')
    assert.equal(componentResponse.ok, true)
    assert.equal(
        componentPayload.models[0].sourceUrl,
        'models/resolved-model.step'
    )
    assert.equal(modelResponse.ok, true)
    assert.equal(modelText, 'ISO-10303-21;')
})

/**
 * Verifies public pages and crawler assets are reachable without auth and do
 * not expose accidental noindex directives.
 */
test('server exposes public indexable app URLs and crawl assets', async (t) => {
    const server = await ServerProcess.startApp(t)

    const publicPaths = [
        '/',
        '/index.html',
        '/schematic',
        '/pcb',
        '/3d',
        '/bom',
        '/diagnostics',
        '/demo/kicad',
        '/demo/altium',
        '/altium-pcbdoc-viewer',
        '/altium-schdoc-viewer',
        '/kicad-viewer-online',
        '/kicad-project-viewer',
        '/ecad-viewer-no-upload',
        '/altium-kicad-browser-viewer',
        '/pcb-3d-viewer-browser',
        '/bom-viewer-kicad-altium',
        '/robots.txt',
        '/sitemap.xml'
    ]

    for (const publicPath of publicPaths) {
        const response = await server.fetch(publicPath)
        assert.equal(response.status, 200, publicPath + ' should return 200')
    }

    const indexResponse = await server.fetch('/schematic')
    const indexHtml = await indexResponse.text()
    const robotsResponse = await server.fetch('/robots.txt')
    const robotsText = await robotsResponse.text()
    const sitemapResponse = await server.fetch('/sitemap.xml')
    const sitemapText = await sitemapResponse.text()

    assert.doesNotMatch(indexHtml, /noindex/i)
    assert.match(indexHtml, /rel="canonical"/)
    assert.doesNotMatch(robotsText, /^Disallow:\s*\/$/m)
    assert.match(robotsText, /^Allow: \/$/m)
    assert.match(sitemapText, /https:\/\/ecadforge\.app\//)
})
