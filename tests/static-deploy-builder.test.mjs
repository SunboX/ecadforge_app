import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { constants } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const rootUrl = new URL('../', import.meta.url)
const rootPath = fileURLToPath(rootUrl)
const builderUrl = new URL('../src/StaticDeployBuilder.mjs', import.meta.url)

/**
 * Checks whether a repository file exists.
 * @param {URL} fileUrl
 * @returns {Promise<boolean>}
 */
async function exists(fileUrl) {
    try {
        await access(fileUrl, constants.F_OK)
        return true
    } catch {
        return false
    }
}

/**
 * Asserts that a built static deploy file exists.
 * @param {string} outputRoot
 * @param {string} relativePath
 * @returns {Promise<string>}
 */
async function readRequiredOutputFile(outputRoot, relativePath) {
    const filePath = path.join(outputRoot, relativePath)
    const source = await readFile(filePath, 'utf8')

    assert.notEqual(source.trim(), '', relativePath + ' is empty')

    return source
}

/**
 * Asserts that a deployed asset did not receive the app HTML shell.
 * @param {string} source
 * @param {string} relativePath
 * @returns {void}
 */
function assertNotHtmlShell(source, relativePath) {
    assert.doesNotMatch(
        source.trimStart().slice(0, 120),
        /<!doctype html>/i,
        relativePath + ' contains the app HTML shell'
    )
}

/**
 * Imports a fresh copy of the static deploy builder.
 * @returns {Promise<typeof import('../src/StaticDeployBuilder.mjs')>}
 */
async function importStaticDeployBuilder() {
    return import(builderUrl.href + '?test=' + Date.now())
}

/**
 * Verifies the static deploy builder emits the same cache-busted shell and
 * browser-safe module graph that the local Node server serves dynamically.
 */
test('static deploy builder writes versioned Apache assets', async (t) => {
    assert.equal(
        await exists(builderUrl),
        true,
        'Missing src/StaticDeployBuilder.mjs'
    )

    const packageRaw = await readFile(
        new URL('../package.json', import.meta.url)
    )
    const pkg = JSON.parse(packageRaw)
    const deployRoot = await mkdtemp(
        path.join(tmpdir(), 'ecadforge-static-deploy-')
    )
    const { StaticDeployBuilder } = await importStaticDeployBuilder()

    t.after(async () => {
        await rm(deployRoot, { force: true, recursive: true })
    })

    const { releaseId, releaseRoot: outputRoot } =
        await StaticDeployBuilder.build({
            projectRoot: rootPath,
            sourceRoot: path.join(rootPath, 'src'),
            outputRoot: deployRoot
        })
    const base = '/releases/' + releaseId

    for (const slug of ['impressum', 'terms', 'refunds', 'privacy']) {
        const legalHtml = await readRequiredOutputFile(
            outputRoot,
            `${slug}.html`
        )
        assert.match(legalHtml, /<address>/)
        assert.ok(legalHtml.includes(`src="${base}/legal/main.mjs`))
        assert.ok(!legalHtml.includes(`src="${base}/main.mjs`))
        assert.ok(legalHtml.includes(`href="${base}/styles/50-legal.css`))
    }
    await readRequiredOutputFile(outputRoot, 'styles/50-legal.css')

    const indexHtml = await readFile(
        path.join(outputRoot, 'index.html'),
        'utf8'
    )
    assert.equal(
        await readRequiredOutputFile(outputRoot, 'llms.txt'),
        await readFile(new URL('../src/llms.txt', import.meta.url), 'utf8')
    )
    const occtImporterPath =
        'node_modules/@sunbox/occt-import-js/dist/occt-import-js.js'
    const occtWorkerPath =
        'node_modules/@sunbox/occt-import-js/dist/occt-import-js-worker.js'
    const occtWasmPath =
        'node_modules/@sunbox/occt-import-js/dist/occt-import-js.wasm'
    const occtExceptionPath =
        'node_modules/@sunbox/occt-import-js/dist/OCCT_LGPL_EXCEPTION.txt'
    const [
        occtImporterSource,
        occtWorkerSource,
        occtWasmSource,
        occtExceptionSource
    ] = await Promise.all([
        readFile(path.join(outputRoot, occtImporterPath)),
        readFile(path.join(outputRoot, occtWorkerPath)),
        readFile(path.join(outputRoot, occtWasmPath)),
        readFile(path.join(outputRoot, occtExceptionPath))
    ])
    const [
        installedOcctImporter,
        installedOcctWorker,
        installedOcctWasm,
        installedOcctException
    ] = await Promise.all([
        readFile(path.join(rootPath, occtImporterPath)),
        readFile(path.join(rootPath, occtWorkerPath)),
        readFile(path.join(rootPath, occtWasmPath)),
        readFile(path.join(rootPath, occtExceptionPath))
    ])
    const htaccessSource = await readFile(
        path.join(deployRoot, '.htaccess'),
        'utf8'
    )

    assert.ok(indexHtml.includes(`"${base}/style.css?v=${pkg.version}"`))
    assert.ok(indexHtml.includes(`"${base}/main.mjs?v=${pkg.version}"`))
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
    assert.deepEqual(occtImporterSource, installedOcctImporter)
    assert.deepEqual(occtWorkerSource, installedOcctWorker)
    assert.deepEqual(occtWasmSource, installedOcctWasm)
    assert.deepEqual(occtExceptionSource, installedOcctException)
    assert.match(String(occtWorkerSource), /import\s*\(/u)
    assert.doesNotMatch(String(occtWorkerSource), /importScripts/u)
    // The 3D viewer loads these modules by their address while the app runs.
    for (const [relativePath, exportName] of [
        ['build/three.module.js', 'WebGLRenderer'],
        ['examples/jsm/controls/OrbitControls.js', 'OrbitControls'],
        ['examples/jsm/loaders/VRMLLoader.js', 'VRMLLoader'],
        ['examples/jsm/loaders/3MFLoader.js', 'ThreeMFLoader']
    ]) {
        const source = await readRequiredOutputFile(
            outputRoot,
            'node_modules/three/' + relativePath
        )
        const exported = [...source.matchAll(/export\s*\{([^}]*)\}/g)]
            .flatMap(([, names]) => names.split(','))
            .map((name) =>
                name
                    .trim()
                    .split(/\s+as\s+/)
                    .at(-1)
            )
        assert.ok(exported.includes(exportName), relativePath)
    }
    assert.match(htaccessSource, /Header set Origin-Agent-Cluster "\?1"/)
    assert.match(
        htaccessSource,
        /Header set Permissions-Policy "tools=\(self\)"/
    )
    assert.match(htaccessSource, /RewriteEngine On/)
})

/**
 * Verifies only files with the release in their address stay in the browser
 * cache. The environment variable is set for direct requests of such files, so
 * neither pages nor errors get the long lifetime, however Apache finds them.
 */
test('Apache lets browsers keep release files but no page', async () => {
    const { StaticDeployBuilder } = await importStaticDeployBuilder()
    const lines = StaticDeployBuilder.buildApacheCachePolicy({
        releaseId: '1.0.0-test',
        documents: ['page.html', 'robots.txt']
    })
        .split('\n')
        .map((line) => line.trim())

    assert.deepEqual(
        lines.filter((line) => line.includes('RELEASE_FILE')),
        [
            'RewriteRule ^releases/. - [E=RELEASE_FILE:1,END]',
            'Header set Cache-Control "public, max-age=31536000, immutable" env=RELEASE_FILE',
            'Header set Cache-Control "no-store, no-cache, must-revalidate, max-age=0" env=!RELEASE_FILE'
        ]
    )
    // Content negotiation runs the rules again with the rewritten address of a
    // page, so the address the browser asked for has to decide.
    const lifetime = lines.findIndex((line) => line.includes('[E='))
    assert.deepEqual(lines.slice(lifetime - 2, lifetime + 2), [
        'RewriteRule ^releases/. - [R=404,END]',
        'RewriteCond %{THE_REQUEST} \\s/+releases/',
        'RewriteRule ^releases/. - [E=RELEASE_FILE:1,END]',
        'RewriteRule ^releases/. - [END]'
    ])
})

/**
 * Verifies extensionless app routes still reach the SPA shell when their path
 * also names a physical directory containing browser assets.
 */
test('Apache fallback serves app routes that match asset directories', async () => {
    const { StaticDeployBuilder } = await importStaticDeployBuilder()
    const htaccessSource = StaticDeployBuilder.buildApacheCachePolicy({
        releaseId: '1.0.0-test'
    })
    const extensionlessFallback = [
        '    RewriteCond %{REQUEST_FILENAME} !-f',
        '    RewriteCond %{REQUEST_URI} !\\.[^/]+$',
        '    RewriteRule ^ releases/1.0.0-test/index.php [END]'
    ].join('\n')

    assert.ok(
        htaccessSource.includes(extensionlessFallback),
        'extensionless directory routes should not be excluded from SPA fallback'
    )
})

/**
 * Verifies the rule that hides release pages looks at the requested address.
 * Without it Apache answers 404 for `/page` while a root `page.html` of an
 * earlier deployment makes it negotiate the content first.
 */
test('Apache hides release pages only when they are requested directly', async () => {
    const { StaticDeployBuilder } = await importStaticDeployBuilder()
    const lines = StaticDeployBuilder.buildApacheCachePolicy({
        releaseId: '1.0.0-test',
        documents: ['page.html']
    }).split('\n')
    const hidden = lines.findIndex((line) =>
        line.includes('^releases/[^/]+/[^/]+\\.(?:html|php)')
    )

    assert.match(lines[hidden], /\[R=404,END\]/)
    assert.equal(
        lines[hidden - 1],
        '    RewriteCond %{THE_REQUEST} \\s/+releases/'
    )
    assert.ok(
        lines.includes(
            '    RewriteRule ^(page)(?:\\.html)?$ releases/1.0.0-test/$1.html [END]'
        )
    )
})
