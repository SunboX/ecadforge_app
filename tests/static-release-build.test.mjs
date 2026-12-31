import assert from 'node:assert/strict'
import {
    copyFile,
    mkdir,
    mkdtemp,
    readFile,
    readdir,
    rm,
    writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import {
    PcbAssemblyMeshUtils,
    PcbAssemblyStepWriter
} from 'pcb-scene3d-viewer/scene3d'
import { REVISION } from 'three'
import { ReadStepFile } from 'trislate'
import { StaticDeployBuilder } from '../src/StaticDeployBuilder.mjs'
import { StaticReleaseRewriter } from '../src/StaticReleaseRewriter.mjs'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const STATIC_IMPORT = /(?:\bfrom|\bimport)"([\w./:@?=-]+)"/g
const LAZY_IMPORT = /\bimport\("([\w./:@?=-]+)"\)/g
const IMPORT_WORKER = 'node_modules/trislate/src/browser/import-worker.mjs'
const GEOMETRY_WORKER =
    'node_modules/pcb-scene3d-viewer/src/PcbScene3dGeometryWorker.mjs'
const scratch = await mkdtemp(path.join(tmpdir(), 'static-release-'))
const outputRoot = path.join(scratch, 'deploy')
const build = await StaticDeployBuilder.build({
    projectRoot,
    sourceRoot: path.join(projectRoot, 'src'),
    outputRoot
})
const files = await StaticReleaseRewriter.listFiles(build.releaseRoot)
const base = '/releases/' + build.releaseId + '/'
const pages = files.filter((file) => /^[^/]+\.html$/.test(file))

test.after(() => rm(scratch, { recursive: true, force: true }))

/**
 * Reads one release file.
 * @param {string} file
 * @returns {Promise<string>}
 */
function readRelease(file) {
    return readFile(path.join(build.releaseRoot, file), 'utf8')
}

/**
 * Reads all modules of the release as one text.
 * @returns {Promise<string>}
 */
async function readScripts() {
    const modules = files.filter((file) => /\.mjs$/.test(file))
    return (await Promise.all(modules.map(readRelease))).join('\n')
}

/**
 * Collects the files a browser loads with one module.
 * @param {string} entry Release file.
 * @param {RegExp[]} patterns Kinds of imports to follow.
 * @returns {Promise<Set<string>>}
 */
async function collectModules(entry, patterns) {
    const seen = new Set([entry])
    for (const file of seen) {
        const source = await readRelease(file)
        for (const pattern of patterns) {
            for (const [, name] of source.matchAll(pattern)) {
                if (!/^\.{0,2}\//.test(name)) {
                    assert.match(name, /^node:/, file + ' names ' + name)
                    continue
                }
                const url = new URL(name, 'https://site.test' + base + file)
                assert.ok(
                    url.pathname.startsWith(base),
                    file + ' leaves its release with ' + name
                )
                seen.add(url.pathname.slice(base.length))
            }
        }
    }
    return seen
}

test('the build holds one release and the two files that activate it', async () => {
    assert.deepEqual((await readdir(outputRoot)).sort(), [
        '.htaccess',
        'package.json',
        'releases'
    ])
    assert.deepEqual(await readdir(path.join(outputRoot, 'releases')), [
        build.releaseId
    ])
    assert.match(build.releaseId, /^\d+\.\d+\.\d+-[0-9a-f]{12}$/)
    assert.ok(build.releaseId.startsWith(build.version + '-'))
    for (const [rootFile, releaseFile] of [
        ['.htaccess', StaticDeployBuilder.activationFile],
        ['package.json', 'package.json']
    ]) {
        assert.equal(
            await readFile(path.join(outputRoot, rootFile), 'utf8'),
            await readRelease(releaseFile)
        )
    }
    // Apache would apply such a file to the release directory.
    assert.equal(files.includes('.htaccess'), false)
})

test('pages load scripts and styles of their own release only', async () => {
    assert.ok(pages.length > 5)
    for (const page of pages) {
        const html = await readRelease(page)
        const assets = [
            ...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g),
            ...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)
        ].map((match) => match[1])
        assert.ok(assets.length > 0, page)
        for (const asset of assets) {
            assert.ok(asset.startsWith(base), page + ' loads ' + asset)
            const file = asset.slice(base.length).split('?')[0]
            assert.ok(files.includes(file), page + ' misses ' + asset)
        }
    }
    // Bundled modules name no package, so no page needs an import map.
    assert.doesNotMatch(await readRelease('index.html'), /importmap/)
})

test('the release resolves interface icons within the initial document', async () => {
    const html = await readRelease('index.html')
    assert.match(
        html,
        /<body[^>]*>\s*<!-- UI icons -->[\s\S]+?<symbol id="ui-icon-file"/u
    )
    assert.match(html, /<use\s+href="#ui-icon-file"/u)
    assert.match(html, /MIT License[\s\S]*Copyright[\s\S]*Paweł Kuna/u)
    assert.doesNotMatch(html, /\/icons\/ui\.svg/u)
    assert.doesNotMatch(await readScripts(), /\/icons\/ui\.svg/u)
    assert.equal(files.includes('icons/ui.svg'), false)
})

test('every module reachable from the app stays inside its release', async () => {
    const modules = files.filter((file) => /\.m?js$/.test(file))
    const reached = new Set()
    for (const file of modules) {
        if (file.startsWith('chunks/')) continue
        for (const name of await collectModules(file, [
            STATIC_IMPORT,
            LAZY_IMPORT
        ])) {
            assert.ok(files.includes(name), file + ' misses ' + name)
            reached.add(name)
        }
    }
    assert.deepEqual([...reached].sort(), modules)
    for (const worker of [
        'workers/ecad-parser.worker.mjs',
        'workers/pcb-scene3d.worker.mjs',
        'workers/spice-simulation.worker.mjs',
        'ui/PcbObjectOpacityPreviewWorker.mjs',
        GEOMETRY_WORKER,
        IMPORT_WORKER,
        ...['altium', 'circuitjson', 'gerber', 'kicad'].map(
            (name) =>
                `node_modules/${name}-toolkit/src/workers/parser.worker.mjs`
        )
    ]) {
        assert.ok(reached.has(worker), worker)
    }
})

test('the deployed 3D controls and model loaders use the installed renderer', async (t) => {
    const root = path.join(build.releaseRoot, 'node_modules/three')
    // Browsers read each script of the release as a module, older versions of
    // Node.js only with this note. It goes again, because the release id
    // follows every file.
    const note = path.join(root, 'package.json')
    await writeFile(note, '{"type":"module"}')
    t.after(() => rm(note))
    const [three, { OrbitControls }, { ThreeMFLoader }, { VRMLLoader }] =
        await Promise.all(
            [
                'build/three.module.js',
                'examples/jsm/controls/OrbitControls.js',
                'examples/jsm/loaders/3MFLoader.js',
                'examples/jsm/loaders/VRMLLoader.js'
            ].map((file) => import(pathToFileURL(path.join(root, file)).href))
        )

    assert.equal(three.REVISION, REVISION)
    const controls = new OrbitControls(new three.PerspectiveCamera())
    assert.ok(controls instanceof three.Controls)
    assert.ok(new ThreeMFLoader() instanceof three.Loader)
    assert.ok(new VRMLLoader() instanceof three.Loader)
})

test('addresses beside a module name files of the release', async () => {
    const sourceRoot = path.join(projectRoot, 'src')
    const address = /new URL\(\s*'([^']+)',\s*import\.meta\.url\s*\)/g
    const found = []
    for (const file of await StaticReleaseRewriter.listFiles(sourceRoot)) {
        if (!file.endsWith('.mjs')) continue
        const source = await readFile(path.join(sourceRoot, file), 'utf8')
        for (const [, name] of source.matchAll(address)) {
            const target = new URL(name, 'https://site.test/' + file).pathname
            assert.ok(files.includes(target.slice(1)), file + ': ' + name)
            found.push(target)
        }
    }
    // The 3D view asks for the entry module before it loads ahead.
    assert.ok(found.includes('/main.mjs'))
})

test('the app starts with a few requests', async () => {
    const start = await collectModules('main.mjs', [STATIC_IMPORT])
    assert.ok(start.size <= 40, start.size + ' modules start the app')
    assert.ok(files.length < 250, files.length + ' files in the release')
    for (const page of pages) {
        const html = await readRelease(page)
        for (const [, url] of html.matchAll(
            /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g
        )) {
            const file = url.slice(base.length).split('?')[0]
            assert.doesNotMatch(await readRelease(file), /@import/, file)
        }
    }
})

test('startup includes the entire static graph exactly once and leaves out lazy modules', async () => {
    const html = await readRelease('index.html')
    const manifest = html.match(
        /<script data-startup-modules type="application\/json">(.*?)<\/script>/
    )
    assert.ok(manifest)
    assert.ok(html.indexOf('<meta charset=') < manifest.index)
    const listed = JSON.parse(manifest[1])
    assert.doesNotMatch(html, /<script[^>]+type="module"[^>]+\ssrc=/)
    const scripts = [...html.matchAll(/<script\b[^>]*\sdata-startup\s[^>]*>/g)]
        .map(([tag]) => tag)
        .filter((tag) => tag.includes('type="module"'))
    const entries = scripts.map((tag) => tag.match(/\sdata-src="([^"]+)"/)?.[1])
    assert.deepEqual(entries, [
        base + 'startGitProject.mjs?v=' + build.version,
        base + 'main.mjs?v=' + build.version,
        base + 'legal/main.mjs?v=' + build.version
    ])
    assert.deepEqual(
        scripts.map((tag) => /\sdata-early(?:\s|>)/.test(tag)),
        [true, false, false]
    )
    const expected = new Set()
    for (const url of entries) {
        const entry = url.slice(base.length).split('?')[0]
        const modules = await collectModules(entry, [STATIC_IMPORT])
        for (const file of modules) {
            const bytes = Buffer.byteLength(await readRelease(file))
            assert.ok(
                bytes <= 384 * 1024,
                file + ' has ' + bytes + ' startup bytes'
            )
            expected.add(file === entry ? url : base + file)
        }
        if (url === entries[0]) {
            // The guard can run this entry as soon as the prefix is complete.
            const prefix = listed.slice(0, listed.indexOf(url) + 1)
            assert.deepEqual(prefix.toSorted(), [...expected].sort())
            assert.ok(prefix.length < listed.length - entries.length)
        }
    }
    assert.ok(expected.size)
    assert.deepEqual(listed.toSorted(), [...expected].sort())
})

test('STEP hints point only to the large lazy chunks of the deployed reader', async () => {
    const html = await readRelease('index.html')
    const manifest = html.match(
        /<script data-step-modules type="application\/json">(.*?)<\/script>/
    )
    assert.ok(manifest)
    const paths = JSON.parse(manifest[1])
    assert.ok(paths.length > 0)
    assert.equal(new Set(paths).size, paths.length)
    const startup = await collectModules('main.mjs', [STATIC_IMPORT])
    const worker = await collectModules(IMPORT_WORKER, [
        STATIC_IMPORT,
        LAZY_IMPORT
    ])
    for (const url of paths) {
        assert.ok(url.startsWith(base + 'chunks/'))
        const file = url.slice(base.length)
        assert.ok(worker.has(file))
        assert.ok(!startup.has(file))
        assert.ok(Buffer.byteLength(await readRelease(file)) >= 256 * 1024)
    }
})

/**
 * Sends one request to a worker of the release, in a thread with the
 * messages of a browser worker.
 * @param {string} entry Worker module relative to the release root.
 * @param {object} request
 * @param {string} [releaseRoot] Directory that holds the release.
 * @returns {Promise<object>} Its answer. Rejects when the worker fails.
 */
async function askWorker(entry, request, releaseRoot = build.releaseRoot) {
    const file = path.join(releaseRoot, entry)
    const script = `import { parentPort } from 'node:worker_threads'
        globalThis.location = { href: 'https://site.test/' }
        globalThis.self = globalThis
        Object.assign(globalThis, {
            addEventListener: (type, listener) =>
                parentPort.on(type, (data) => listener({ data })),
            postMessage: (message, transfer) =>
                parentPort.postMessage(message, transfer)
        })
        await import(${JSON.stringify(pathToFileURL(file).href)})`
    const worker = new Worker(
        new URL('data:text/javascript,' + encodeURIComponent(script))
    )
    try {
        return await new Promise((resolve, reject) => {
            worker.once('message', resolve)
            worker.once('error', reject)
            worker.postMessage(request)
        })
    } finally {
        await worker.terminate()
    }
}

test('the deployed geometry worker builds shaded board edges without an outline', async () => {
    const answer = await askWorker(GEOMETRY_WORKER, {
        type: 'scene3d:geometry-build',
        requestId: 1,
        kind: 'board',
        threeModuleUrl: import.meta.resolve('three'),
        sceneDescription: {
            board: {
                widthMil: 300,
                heightMil: 200,
                thicknessMil: 62,
                viewColors: { surfaceColor: 0x103052, edgeColor: 0xefefef }
            },
            detail: {}
        }
    })
    assert.equal(answer.type, 'scene3d:geometry-success', answer.message)
    const objects = [answer.geometry.object]
    for (const object of objects) objects.push(...object.children)
    assert.ok(
        objects.some((object) => object.userData.scene3dBoardFaceMaterial)
    )
    assert.ok(!objects.some((object) => object.type.startsWith('Line')))
})

test('the import worker of the release reads STEP models as the package does', async () => {
    const step = new TextEncoder().encode(
        PcbAssemblyStepWriter.write({
            name: 'made-up',
            meshes: [
                PcbAssemblyMeshUtils.cylinder('part', {
                    radius: 50,
                    height: 10,
                    segments: 16
                })
            ]
        })
    )
    const params = { linearUnit: 'inch', angularDeflection: 0.35 }
    const expected = await ReadStepFile(step, params)
    const { id, result } = await askWorker(IMPORT_WORKER, {
        id: 7,
        format: 'step',
        buffer: step,
        params
    })

    assert.equal(id, 7)
    assert.equal(result.success, true)
    assert.equal(result.meshes.length, 1)
    const [mesh] = result.meshes
    const [wanted] = expected.meshes
    assert.ok(mesh.index.array.length > 0)
    assert.deepEqual([...mesh.index.array], [...wanted.index.array])
    assert.deepEqual(
        [...mesh.attributes.position.array],
        [...wanted.attributes.position.array]
    )
    assert.deepEqual(
        files.filter((file) => file.endsWith('.wasm')),
        []
    )
})

test('the deployed STEP worker keeps individual colors under a shared surface style', async () => {
    const size = { width: 40, depth: 30, height: 10 }
    const model = PcbAssemblyStepWriter.write({
        meshes: [
            PcbAssemblyMeshUtils.box('left', { ...size, color: [1, 0, 0] }),
            PcbAssemblyMeshUtils.box('right', {
                ...size,
                x: 60,
                color: [0, 1, 0]
            })
        ]
    })
    // Give the compound the first body's color. Its container references
    // the style before its definition, as allowed in a STEP exchange file.
    const [, shape, context] = model.match(
        /^(#\d+)=ADVANCED_BREP_SHAPE_REPRESENTATION\(.*,(#\d+)\);/m
    )
    const [, paint] = model.match(/^(#\d+)=PRESENTATION_STYLE_ASSIGNMENT/m)
    const next = Number([...model.matchAll(/^#(\d+)=/gm)].at(-1)[1]) + 1
    const style =
        `#${next}=MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(#${next + 1}),${context});\n` +
        `#${next + 1}=STYLED_ITEM('',(${paint}),${shape});\n`
    const end = model.lastIndexOf('ENDSEC;')
    assert.ok(end > model.indexOf('DATA;'))
    const compound = model.slice(0, end) + style + model.slice(end)
    const { result } = await askWorker(IMPORT_WORKER, {
        id: 8,
        format: 'step',
        buffer: new TextEncoder().encode(compound),
        params: { linearUnit: 'inch' }
    })

    assert.deepEqual(
        result.meshes.map((mesh) => mesh.color),
        [
            [1, 0, 0],
            [0, 1, 0]
        ]
    )
})

test('the import worker starts small and reports a reader that does not arrive', async () => {
    const start = await collectModules(IMPORT_WORKER, [STATIC_IMPORT])
    const all = await collectModules(IMPORT_WORKER, [
        STATIC_IMPORT,
        LAZY_IMPORT
    ])
    const measure = async (names) =>
        (await Promise.all([...names].map(readRelease))).join('').length
    // The mesher and the readers follow with the first file.
    assert.ok((await measure(start)) * 20 < (await measure(all)))

    // Keep retries cheap on the shared host without going back to one
    // request per source file. This includes the other lazy readers.
    assert.ok(all.size <= 20, all.size + ' modules for the import worker')
    for (const file of all) {
        const bytes = Buffer.byteLength(await readRelease(file))
        assert.ok(bytes <= 1024 * 1024, file + ' has ' + bytes + ' bytes')
    }

    // A browser that gets no more than the start of the worker.
    const partialRoot = path.join(scratch, 'partial')
    for (const name of start) {
        const target = path.join(partialRoot, name)
        await mkdir(path.dirname(target), { recursive: true })
        await copyFile(path.join(build.releaseRoot, name), target)
    }
    // Without this error the 3D view would wait for the model forever.
    await assert.rejects(
        askWorker(
            IMPORT_WORKER,
            { id: 1, format: 'step', buffer: new Uint8Array(1) },
            partialRoot
        ),
        { code: 'ERR_MODULE_NOT_FOUND' }
    )
})

test('no asset is addressed by a root path that a release switch changes', async () => {
    const assets = StaticReleaseRewriter.indexAssets(files)
    for (const file of files) {
        if (!/\.(?:html|mjs|js|css)$/.test(file)) continue
        const source = await readRelease(file)
        assert.equal(
            StaticReleaseRewriter.rewriteAssetPaths(source, assets, '/moved'),
            source,
            file + ' addresses an asset outside of its release'
        )
        assert.ok(!source.includes('/releases/pending'), file)
    }
    const scripts = await readScripts()
    assert.ok(scripts.includes(`"${base}i18n/"`))
    assert.ok(scripts.includes(`"${base}demo/kicad/`))
})

test('public addresses keep their root path', async () => {
    const html = await readRelease('index.html')
    assert.match(html, /href="\/favicon\.svg/)
    assert.match(html, /href="\/privacy\.html"/)
    assert.ok(files.includes('og/ecad-forge-3d.png'))
    assert.match(
        html,
        /property="og:image"\s+content="https:\/\/ecadforge\.app\/og\/ecad-forge-3d\.png"/
    )
    assert.match(
        html,
        /name="twitter:image"\s+content="https:\/\/ecadforge\.app\/og\/ecad-forge-3d\.png"/
    )
    assert.match(
        await readRelease('kicad-viewer-online.html'),
        /"\/demo\/kicad"/
    )
    assert.match(await readScripts(), /"\/api\/app-meta"/)

    const policy = await readRelease(StaticDeployBuilder.activationFile)
    for (const file of files.filter((name) =>
        /^[^/]+\.(?:html|svg|txt|xml)$/.test(name)
    )) {
        const name = file.replace(/\.html$/, '').replaceAll('.', '\\.')
        assert.match(policy, new RegExp(name.replaceAll('\\', '\\\\')), file)
    }
})

/**
 * Applies the rules for release addresses to a direct request, as Apache does:
 * the first rule that matches ends the search.
 * @param {string} policy
 * @param {string} address
 * @returns {string} The flags of that rule.
 */
function answerDirectRequest(policy, address) {
    const lines = policy.split('\n').map((line) => line.trim())
    for (const [index, line] of lines.entries()) {
        const [, pattern, flags] =
            line.match(/^RewriteRule (\S+) - \[(.+)\]$/) || []
        if (!pattern || !new RegExp(pattern).test(address)) continue
        // Every address of this test names an existing file.
        if (lines[index - 1].endsWith('%{REQUEST_FILENAME} !-f')) continue
        return flags
    }
    return ''
}

test('server files and pages of a release have no address below /releases/', async () => {
    const policy = await readFile(path.join(outputRoot, '.htaccess'), 'utf8')
    const closed = files.filter(
        (file) =>
            answerDirectRequest(policy, base.slice(1) + file) === 'R=404,END'
    )

    assert.deepEqual(
        closed.sort(),
        files
            .filter(
                (file) =>
                    /\.(?:html|php)$/.test(file) ||
                    file === StaticDeployBuilder.activationFile
            )
            .sort()
    )
    assert.ok(closed.some((file) => file.startsWith('server/')))
    assert.ok(closed.includes(StaticDeployBuilder.activationFile))
    for (const file of closed) {
        assert.equal(
            answerDirectRequest(policy, base.slice(1) + file + '/more'),
            'R=404,END',
            file
        )
    }
})

test('only release assets move, routes and foreign addresses stay', () => {
    const assets = StaticReleaseRewriter.indexAssets([
        'index.html',
        'main.mjs',
        'demo/board/a.pcb',
        'og/image.png'
    ])
    const rewrite = (source) =>
        StaticReleaseRewriter.rewriteAssetPaths(source, assets, '/releases/x')
    assert.equal(rewrite('"/main.mjs?v=1"'), '"/releases/x/main.mjs?v=1"')
    assert.equal(rewrite("'/demo/' + name"), "'/releases/x/demo/' + name")
    assert.equal(
        rewrite('`/demo/board/${name}`'),
        '`/releases/x/demo/board/${name}`'
    )
    assert.equal(
        rewrite('url(/demo/board/a.pcb)'),
        'url(/releases/x/demo/board/a.pcb)'
    )
    assert.equal(
        rewrite('"/demo/board/missing.pcb"'),
        '"/releases/x/demo/board/missing.pcb"'
    )
    for (const kept of [
        '"/demo/board"',
        '"/missing.mjs"',
        '"/index.html"',
        '"/og/image.png"',
        '"/api/app-meta"',
        '"https://other.test/main.mjs"',
        '"//other.test/main.mjs"'
    ]) {
        assert.equal(rewrite(kept), kept)
    }
})

test('the release id follows the content of the build', async () => {
    const again = path.join(scratch, 'again')
    const repeated = await StaticDeployBuilder.build({
        projectRoot,
        sourceRoot: path.join(projectRoot, 'src'),
        outputRoot: again
    })
    assert.equal(repeated.releaseId, build.releaseId)
    await writeFile(path.join(repeated.releaseRoot, 'main.mjs'), 'changed')
    assert.notEqual(
        await StaticReleaseRewriter.createReleaseId(
            repeated.releaseRoot,
            build.version
        ),
        await StaticReleaseRewriter.createReleaseId(
            build.releaseRoot,
            build.version
        )
    )
})
