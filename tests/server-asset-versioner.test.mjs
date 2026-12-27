import assert from 'node:assert/strict'
import test from 'node:test'
import { ServerAssetVersioner } from '../src/ServerAssetVersioner.mjs'

const COMMON_TOOLKIT_NAMES = [
    'altium-toolkit',
    'circuitjson-toolkit',
    'gerber-toolkit',
    'kicad-toolkit'
]
const COMMON_TOOLKIT_SUBPATHS = [
    'capabilities',
    'extensions',
    'interaction',
    'manufacturing',
    'parser',
    'project',
    'query',
    'renderers',
    'scene3d',
    'simulation',
    'testing'
]

/**
 * Verifies the HTML shell cache-busts every visible app chrome asset.
 */
test('rewriteHtmlDocument versions favicon link and brand image assets', () => {
    const html = [
        '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
        '<img src="/favicon.svg" alt="" />',
        '<link rel="stylesheet" href="/style.css" />',
        '<script type="module" src="/main.mjs"></script>'
    ].join('\n')

    const rewritten = ServerAssetVersioner.rewriteHtmlDocument(html, '1.4.39')

    assert.match(rewritten, /href="\/favicon\.svg\?v=1\.4\.39"/)
    assert.match(rewritten, /src="\/favicon\.svg\?v=1\.4\.39"/)
    assert.match(rewritten, /href="\/style\.css\?v=1\.4\.39"/)
    assert.match(rewritten, /src="\/main\.mjs\?v=1\.4\.39"/)
})

/**
 * Verifies converged toolkit extensions are resolvable in served browser
 * modules, including static builds that cannot rely on Node package exports.
 */
test('rewriteJavaScriptModule versions converged toolkit extension imports', () => {
    const source = [
        "import { LoadedDesignNetlistService } from 'altium-toolkit/extensions'",
        "import('kicad-toolkit/extensions')",
        "import { CircuitJsonParser } from 'circuitjson-toolkit/extensions'",
        "import { CircuitJsonPcbSvgRenderer } from 'circuitjson-toolkit/extensions'",
        "import { GerberProjectLoader } from 'gerber-toolkit/extensions'",
        "import('gerber-toolkit/extensions')",
        "import { PcbScene3dBuilder } from 'gerber-toolkit/extensions'",
        "import { PcbScene3dRuntime } from 'pcb-scene3d-viewer'",
        "import('pcb-scene3d-viewer/scene3d')",
        "import('@mcp-b/global/iife')",
        "import { decompress } from 'fzstd'",
        "import('fzstd')",
        "import polygonClipping from 'polygon-clipping'",
        "import { orient2d } from 'robust-predicates'",
        "import SplayTree from 'splaytree'"
    ].join('\n')

    const rewritten = ServerAssetVersioner.rewriteJavaScriptModule(
        source,
        '1.4.153'
    )

    assert.match(
        rewritten,
        /from '\/node_modules\/altium-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /import\('\/node_modules\/kicad-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'\)/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/circuitjson-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/circuitjson-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/gerber-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /import\('\/node_modules\/gerber-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'\)/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/gerber-toolkit\/src\/extensions\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/pcb-scene3d-viewer\/src\/index\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /import\('\/node_modules\/pcb-scene3d-viewer\/src\/scene3d\.mjs\?v=1\.4\.153'\)/
    )
    assert.match(
        rewritten,
        /import\('\/node_modules\/@mcp-b\/global\/dist\/index\.iife\.js\?v=1\.4\.153'\)/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/fzstd\/esm\/index\.mjs\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /import\('\/node_modules\/fzstd\/esm\/index\.mjs\?v=1\.4\.153'\)/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/polygon-clipping\/dist\/polygon-clipping\.esm\.js\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/robust-predicates\/index\.js\?v=1\.4\.153'/
    )
    assert.match(
        rewritten,
        /from '\/node_modules\/splaytree\/dist\/splaytree\.js\?v=1\.4\.153'/
    )
})

/**
 * Verifies static hosting mirrors the complete common toolkit subpath layout.
 */
test('resolveBrowserBareSpecifier covers all converged toolkit subpaths', () => {
    for (const toolkitName of COMMON_TOOLKIT_NAMES) {
        assert.equal(
            ServerAssetVersioner.resolveBrowserBareSpecifier(toolkitName),
            '/node_modules/' + toolkitName + '/src/index.mjs'
        )
        for (const subpath of COMMON_TOOLKIT_SUBPATHS) {
            assert.equal(
                ServerAssetVersioner.resolveBrowserBareSpecifier(
                    toolkitName + '/' + subpath
                ),
                '/node_modules/' + toolkitName + '/src/' + subpath + '.mjs'
            )
        }
    }
    assert.equal(
        ServerAssetVersioner.resolveBrowserBareSpecifier(
            'altium-toolkit/not-an-entrypoint'
        ),
        ''
    )
})

/**
 * Verifies assembly export dependencies are resolvable in served browser
 * modules that cannot rely on Node package exports.
 */
test('rewriteJavaScriptModule versions earcut imports', () => {
    const source = "import earcut from 'earcut'"

    const rewritten = ServerAssetVersioner.rewriteJavaScriptModule(
        source,
        '1.7.69'
    )

    assert.match(
        rewritten,
        /from '\/node_modules\/earcut\/src\/earcut\.js\?v=1\.7\.69'/
    )
})

/** Keeps pre-paint scripts on the same deployment version as the app entry. */
test('rewriteHtmlDocument versions local classic and module scripts without changing external scripts', () => {
    const html =
        '<script src="/preferences.mjs"></script><script src="/ui/start.js?v=old"></script><script src="https://example.org/a.js"></script><script src="//example.org/b.js"></script>'
    assert.equal(
        ServerAssetVersioner.rewriteHtmlDocument(html, '2.0.1'),
        '<script src="/preferences.mjs?v=2.0.1"></script><script src="/ui/start.js?v=2.0.1"></script><script src="https://example.org/a.js"></script><script src="//example.org/b.js"></script>'
    )
})
