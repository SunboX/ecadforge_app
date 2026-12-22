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
    const mainSource = await readFile(path.join(outputRoot, 'main.mjs'), 'utf8')
    assert.equal(
        await readRequiredOutputFile(outputRoot, 'llms.txt'),
        await readFile(new URL('../src/llms.txt', import.meta.url), 'utf8')
    )
    const webMcpLoaderSource = await readFile(
        path.join(outputRoot, 'core', 'webmcp', 'WebMcpRuntimeLoader.mjs'),
        'utf8'
    )
    const parserWorkerSource = await readFile(
        path.join(outputRoot, 'workers', 'ecad-parser.worker.mjs'),
        'utf8'
    )
    const altiumParserSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/altium-toolkit/src/parser.mjs'
    )
    const kicadParserSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/kicad-toolkit/src/parser.mjs'
    )
    const circuitJsonToolkitSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/circuitjson-toolkit/src/index.mjs'
    )
    const gerberToolkitSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/gerber-toolkit/src/parser.mjs'
    )
    const scene3dViewerSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/pcb-scene3d-viewer/src/PcbModelArchiveExporter.mjs'
    )
    for (const moduleName of [
        'PcbScene3dGeometryWorker',
        'PcbScene3dGeometryWorkerClient',
        'PcbScene3dGeneratedGeometryBuilder',
        'PcbScene3dGeometryTransfer'
    ]) {
        const modulePath =
            'node_modules/pcb-scene3d-viewer/src/' + moduleName + '.mjs'
        const source = await readRequiredOutputFile(outputRoot, modulePath)
        assertNotHtmlShell(source, modulePath)
        if (moduleName === 'PcbScene3dGeometryWorkerClient') {
            assert.ok(
                source.includes(
                    'PcbScene3dGeometryWorker.mjs?v=' + pkg.version
                ),
                'Generated geometry worker URL must follow the deployed version'
            )
        }
    }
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
    const webMcpRuntimeSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/@mcp-b/global/dist/index.iife.js'
    )
    const earcutSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/earcut/src/earcut.js'
    )
    assertNotHtmlShell(earcutSource, 'node_modules/earcut/src/earcut.js')
    assert.match(earcutSource, /export default function earcut/)
    const fflateSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/fflate/esm/browser.js'
    )
    const polygonClippingSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/polygon-clipping/dist/polygon-clipping.esm.js'
    )
    const robustPredicatesSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/robust-predicates/index.js'
    )
    const robustOrient2dSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/robust-predicates/esm/orient2d.js'
    )
    const splaytreeSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/splaytree/dist/splaytree.js'
    )
    const altiumFontSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/altium-toolkit/src/core/altium/PcbEmbeddedFontExtractor.mjs'
    )
    const threeRuntimeSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/three/build/three.module.js'
    )
    const threeCoreSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/three/build/three.core.js'
    )
    const orbitControlsSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/three/examples/jsm/controls/OrbitControls.js'
    )
    const vrmlLoaderSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/three/examples/jsm/loaders/VRMLLoader.js'
    )
    const chevrotainSource = await readRequiredOutputFile(
        outputRoot,
        'node_modules/three/examples/jsm/libs/chevrotain.module.min.js'
    )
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
    assert.match(
        mainSource,
        new RegExp('\\./AppController\\.mjs\\?v=' + pkg.version)
    )
    assert.match(
        webMcpLoaderSource,
        new RegExp(
            '/node_modules/@mcp-b/global/dist/index\\.iife\\.js\\?v=' +
                pkg.version
        )
    )
    assert.doesNotMatch(
        parserWorkerSource,
        /from ['"]\.\.\/core\/ecad\/EcadParserService\.mjs['"]/
    )
    assert.match(
        parserWorkerSource,
        new RegExp(
            '\\.\\./core/ecad/EcadParserService\\.mjs\\?v=' + pkg.version
        )
    )
    assertNotHtmlShell(
        altiumParserSource,
        'node_modules/altium-toolkit/src/parser.mjs'
    )
    assert.match(altiumParserSource, /export { Parser }/)
    assertNotHtmlShell(
        kicadParserSource,
        'node_modules/kicad-toolkit/src/parser.mjs'
    )
    assert.match(kicadParserSource, /export { Parser }/)
    assertNotHtmlShell(
        circuitJsonToolkitSource,
        'node_modules/circuitjson-toolkit/src/index.mjs'
    )
    assert.match(circuitJsonToolkitSource, /Parser/)
    assertNotHtmlShell(
        gerberToolkitSource,
        'node_modules/gerber-toolkit/src/parser.mjs'
    )
    assert.match(gerberToolkitSource, /export { Parser }/)
    assertNotHtmlShell(
        scene3dViewerSource,
        'node_modules/pcb-scene3d-viewer/src/PcbModelArchiveExporter.mjs'
    )
    assert.match(
        scene3dViewerSource,
        new RegExp('/node_modules/fflate/esm/browser\\.js\\?v=' + pkg.version)
    )
    assert.deepEqual(occtImporterSource, installedOcctImporter)
    assert.deepEqual(occtWorkerSource, installedOcctWorker)
    assert.deepEqual(occtWasmSource, installedOcctWasm)
    assert.deepEqual(occtExceptionSource, installedOcctException)
    assert.match(String(occtWorkerSource), /import\s*\(/u)
    assert.doesNotMatch(String(occtWorkerSource), /importScripts/u)
    assertNotHtmlShell(
        webMcpRuntimeSource,
        'node_modules/@mcp-b/global/dist/index.iife.js'
    )
    assert.match(webMcpRuntimeSource, /initializeWebModelContext/)
    assertNotHtmlShell(fflateSource, 'node_modules/fflate/esm/browser.js')
    assert.match(fflateSource, /unzlibSync/)
    assertNotHtmlShell(
        polygonClippingSource,
        'node_modules/polygon-clipping/dist/polygon-clipping.esm.js'
    )
    assert.match(polygonClippingSource, /export \{ index as default \}/)
    assert.match(
        polygonClippingSource,
        new RegExp(
            '/node_modules/splaytree/dist/splaytree\\.js\\?v=' + pkg.version
        )
    )
    assert.match(
        polygonClippingSource,
        new RegExp(
            '/node_modules/robust-predicates/index\\.js\\?v=' + pkg.version
        )
    )
    assertNotHtmlShell(
        robustPredicatesSource,
        'node_modules/robust-predicates/index.js'
    )
    assert.match(
        robustPredicatesSource,
        new RegExp('\\./esm/orient2d\\.js\\?v=' + pkg.version)
    )
    assertNotHtmlShell(
        robustOrient2dSource,
        'node_modules/robust-predicates/esm/orient2d.js'
    )
    assert.match(robustOrient2dSource, /orient2d/)
    assertNotHtmlShell(
        splaytreeSource,
        'node_modules/splaytree/dist/splaytree.js'
    )
    assert.match(splaytreeSource, /export \{\s*z as default\s*\}/)
    assert.match(
        altiumFontSource,
        new RegExp('/node_modules/fflate/esm/browser\\.js\\?v=' + pkg.version)
    )
    assertNotHtmlShell(
        threeRuntimeSource,
        'node_modules/three/build/three.module.js'
    )
    assert.match(threeRuntimeSource, /three\.core\.js/)
    assertNotHtmlShell(
        threeCoreSource,
        'node_modules/three/build/three.core.js'
    )
    assert.match(threeCoreSource, /REVISION/)
    assertNotHtmlShell(
        orbitControlsSource,
        'node_modules/three/examples/jsm/controls/OrbitControls.js'
    )
    assert.match(orbitControlsSource, /OrbitControls/)
    assertNotHtmlShell(
        vrmlLoaderSource,
        'node_modules/three/examples/jsm/loaders/VRMLLoader.js'
    )
    assert.match(vrmlLoaderSource, /VRMLLoader/)
    assertNotHtmlShell(
        chevrotainSource,
        'node_modules/three/examples/jsm/libs/chevrotain.module.min.js'
    )
    assert.match(chevrotainSource, /chevrotain/)
    assert.match(htaccessSource, /Cache-Control/)
    assert.match(htaccessSource, /no-store/)
    assert.match(htaccessSource, /Header set Origin-Agent-Cluster "\?1"/)
    assert.match(
        htaccessSource,
        /Header set Permissions-Policy "tools=\(self\)"/
    )
    assert.match(htaccessSource, /RewriteEngine On/)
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
    const hidden = lines.findIndex((line) => line.includes('(?:html|php)$ -'))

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
