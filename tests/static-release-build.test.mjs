import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { StaticDeployBuilder } from '../src/StaticDeployBuilder.mjs'
import { StaticReleaseRewriter } from '../src/StaticReleaseRewriter.mjs'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const MODULE_REFERENCES = [
    /(?:\bfrom|\bimport)\s*['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]/g,
    /new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g
]
// The static build has never shipped the loader of 3MF models.
const KNOWN_MISSING_MODULES = new Set([
    'node_modules/three/examples/jsm/loaders/3MFLoader.js'
])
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
 * Removes comments, whose type imports name files the browser never loads.
 * @param {string} source
 * @returns {string}
 */
function withoutComments(source) {
    return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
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
    const { imports } = JSON.parse(
        (await readRelease('index.html')).match(
            /<script type="importmap">([\s\S]*?)<\/script>/
        )[1]
    )
    for (const [name, target] of Object.entries(imports)) {
        assert.ok(target.startsWith(base), name)
        const file = target.slice(base.length)
        assert.ok(
            files.some((entry) =>
                file.endsWith('/') ? entry.startsWith(file) : entry === file
            ),
            name + ' misses ' + target
        )
    }
})

test('every module reachable from the app stays inside its release', async () => {
    const { imports } = JSON.parse(
        (await readRelease('index.html')).match(
            /<script type="importmap">([\s\S]*?)<\/script>/
        )[1]
    )
    const queue = [
        'main.mjs',
        'legal/main.mjs',
        ...files.filter((file) => /^workers\/.*\.mjs$/.test(file))
    ]
    const seen = new Set(queue)
    const missing = []
    for (const file of queue) {
        const source = withoutComments(await readRelease(file))
        for (const pattern of MODULE_REFERENCES) {
            for (const [, name] of source.matchAll(pattern)) {
                const addon = Object.keys(imports).find(
                    (key) => key.endsWith('/') && name.startsWith(key)
                )
                const target =
                    imports[name] ||
                    (addon && imports[addon] + name.slice(addon.length)) ||
                    name
                // Text about modules, such as rewrite rules, is no reference.
                if (!/^[./]/.test(target)) continue
                const url = new URL(target, 'https://site.test' + base + file)
                assert.ok(
                    url.pathname.startsWith(base),
                    file + ' leaves its release with ' + name
                )
                const next = url.pathname.slice(base.length)
                if (!/\.(?:mjs|js)$/.test(next) || seen.has(next)) continue
                seen.add(next)
                if (files.includes(next)) queue.push(next)
                else missing.push(next)
            }
        }
    }
    assert.deepEqual(
        missing.filter((file) => !KNOWN_MISSING_MODULES.has(file)),
        []
    )
    assert.ok(seen.size > 500, 'only ' + seen.size + ' modules were reached')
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
        assert.ok(
            !source.includes('/releases/pending') ||
                file === 'StaticReleaseRewriter.mjs',
            file
        )
    }
    const i18n = await readRelease('I18n.mjs')
    assert.ok(i18n.includes(`'${base}i18n/'`))
    const demos = await readRelease('DemoProjectRegistry.mjs')
    assert.ok(demos.includes(`'${base}demo/kicad/`))
})

test('public addresses keep their root path', async () => {
    const html = await readRelease('index.html')
    assert.match(html, /href="\/favicon\.svg/)
    assert.match(html, /href="\/privacy\.html"/)
    assert.match(html, /src="\/og\/ecadforge-product-preview\.png"/)
    assert.match(
        await readRelease('kicad-viewer-online.html'),
        /"\/demo\/kicad"/
    )
    assert.match(await readRelease('AppMetaLoader.mjs'), /'\/api\/app-meta'/)

    const policy = await readRelease(StaticDeployBuilder.activationFile)
    for (const file of files.filter((name) =>
        /^[^/]+\.(?:html|svg|txt|xml)$/.test(name)
    )) {
        const name = file.replace(/\.html$/, '').replaceAll('.', '\\.')
        assert.match(policy, new RegExp(name.replaceAll('\\', '\\\\')), file)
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
