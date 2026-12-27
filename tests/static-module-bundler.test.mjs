import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { StaticModuleBundler } from '../src/StaticModuleBundler.mjs'
import { StaticReleaseRewriter } from '../src/StaticReleaseRewriter.mjs'

const base = StaticReleaseRewriter.releaseBasePath(
    StaticReleaseRewriter.pendingReleaseId
)
const PAGE = `<!doctype html>
        <script type="importmap">
            { "imports": { "made": "${base}/node_modules/made/index.js", "made/parts/": "${base}/node_modules/made/parts/" } }
        </script>
        <link rel="stylesheet" href="${base}/style.css?v=1" />
        <script src="${base}/classic.mjs?v=1"></script>
        <script type="module" src="${base}/main.mjs?v=1"></script>
        <a href="/other.html">Other</a>`

/**
 * Writes one made release and bundles it.
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files
 * @returns {Promise<{ root: string, read: (file: string) => Promise<string>, list: () => Promise<string[]>, bundle: () => Promise<{ entries: string[], chunks: string[] }> }>}
 */
async function makeRelease(t, files) {
    const root = await mkdtemp(path.join(tmpdir(), 'module-bundler-'))
    t.after(() => rm(root, { recursive: true, force: true }))
    for (const [file, content] of Object.entries(files)) {
        const target = path.join(root, file)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, content)
    }
    return {
        root,
        read: (file) => readFile(path.join(root, file), 'utf8'),
        list: async () =>
            (await StaticReleaseRewriter.listFiles(root)).filter(
                (file) => !file.endsWith('.map')
            ),
        bundle: () => StaticModuleBundler.bundle(root, '1.2.3')
    }
}

test('modules, styles, and packages are joined and the single files removed', async (t) => {
    const release = await makeRelease(t, {
        'index.html': PAGE,
        'classic.mjs': 'window.classic = true',
        'style.css': "@import './styles/a.css';",
        'styles/a.css': '.a { color: red }',
        'main.mjs':
            "import { made } from 'made'\nimport { part } from 'made/parts/part.js'\nimport { own } from './own/own.mjs?v=1'\nglobalThis.bundlerResult = [made, part, own]",
        'own/own.mjs': "export const own = 'own'",
        'own/unused.mjs': 'export const unused = 1',
        'node_modules/made/index.js': "export const made = 'made'",
        'node_modules/made/parts/part.js': "export const part = 'part'",
        'i18n/en.json': '{}'
    })
    const { entries, chunks } = await release.bundle()

    assert.deepEqual(entries, ['main.mjs', 'style.css'])
    assert.deepEqual(chunks, [])
    assert.deepEqual(await release.list(), [
        'classic.mjs',
        'i18n/en.json',
        'index.html',
        'main.mjs',
        'style.css'
    ])
    assert.match(await release.read('style.css'), /\.a\{color:red\}/)
    assert.equal(await release.read('classic.mjs'), 'window.classic = true')
    const html = await release.read('index.html')
    assert.equal(
        html,
        PAGE.replace(/ *<script type="importmap">[\s\S]*?<\/script>\n/, '')
    )
    await import(pathToFileURL(path.join(release.root, 'main.mjs')).href)
    assert.deepEqual(globalThis.bundlerResult, ['made', 'part', 'own'])
    delete globalThis.bundlerResult
})

test('workers and modules loaded by address keep it and share code', async (t) => {
    const release = await makeRelease(t, {
        'index.html': PAGE,
        'classic.mjs': '',
        'style.css': '',
        'main.mjs': `import { shared } from './shared.mjs'
            // new URL('./only-in-a-comment.mjs', import.meta.url)
            console.log(shared, new URL('./workers/a.worker.mjs?v=1', import.meta.url), () => import('./lazy.mjs'))`,
        'lazy.mjs': `const suffix = new URL(import.meta.url).search
            export const load = () => import('${base}/node_modules/made/index.js' + suffix)
            export const runtime = (name) => '${base}/node_modules/runtime/' + name`,
        'shared.mjs': "export const shared = 'shared by page and worker'",
        'workers/a.worker.mjs':
            "import { shared } from '../shared.mjs'\nimport './nested.mjs'\npostMessage(shared)",
        'workers/nested.mjs':
            "new Worker(new URL('../b/b.worker.mjs', import.meta.url))",
        'b/b.worker.mjs': 'postMessage(1)',
        'node_modules/made/index.js': 'export const made = 1',
        'node_modules/runtime/runtime.js': '/* exact */ var  a = 1',
        'node_modules/runtime/runtime.wasm': 'wasm'
    })
    const { entries, chunks } = await release.bundle()

    assert.deepEqual(entries, [
        'b/b.worker.mjs',
        'main.mjs',
        'node_modules/made/index.js',
        'style.css',
        'workers/a.worker.mjs'
    ])
    const files = await release.list()
    for (const file of [...entries, ...chunks]) assert.ok(files.includes(file))
    assert.equal(
        await release.read('node_modules/runtime/runtime.js'),
        '/* exact */ var  a = 1'
    )
    const sources = await Promise.all(
        files.filter((file) => /\.m?js$/.test(file)).map(release.read)
    )
    const holders = sources.filter((source) =>
        source.includes('shared by page and worker')
    )
    assert.equal(holders.length, 1)
    // The lazy module lives in a chunk but answers with its own address.
    assert.ok(
        sources.some((source) => source.includes(`${base}/lazy.mjs?v=1.2.3`))
    )
    assert.ok(sources.every((source) => !source.includes('import.meta.url')))
})

test('a large lazy module loads in smaller parts without exposing extra entries', async (t) => {
    const first = 'a'.repeat(540000)
    const second = 'b'.repeat(540000)
    const release = await makeRelease(t, {
        'index.html': PAGE,
        'classic.mjs': '',
        'style.css': '',
        'main.mjs': "export const load = () => import('./reader.mjs')",
        'reader.mjs': `import { part } from './part.mjs'
            export const read = () => [part, '${second}']`,
        'part.mjs': `export const part = '${first}'`
    })
    const { entries, chunks } = await release.bundle()
    assert.deepEqual(entries, ['main.mjs', 'style.css'])
    const files = await StaticReleaseRewriter.listFiles(release.root)
    assert.ok(!files.includes('part.mjs'))
    assert.ok(!files.includes('part.mjs.map'))
    const source = await release.read('main.mjs')
    assert.ok(source.length < 1000)
    assert.match(source, /import\("[^"]+"\)\.then\(\(\)=>import\("[^"]+"\)\)/)
    assert.ok(chunks.length >= 2)
    for (const chunk of chunks) {
        assert.ok((await release.read(chunk)).length < 1024 * 1024, chunk)
    }
    const main = await import(
        pathToFileURL(path.join(release.root, 'main.mjs')).href
    )
    const reader = await main.load()
    assert.deepEqual(reader.read(), [first, second])
})

test('classes keep the names that errors are reported with', async (t) => {
    const release = await makeRelease(t, {
        'index.html': PAGE,
        'classic.mjs': '',
        'style.css': '',
        'main.mjs':
            "import { MadeError } from './error.mjs'\nglobalThis.bundlerError = new MadeError('text')",
        'error.mjs':
            'class BaseError extends Error { constructor(text) { super(text); this.name = new.target.name } }\nexport class MadeError extends BaseError {}'
    })
    await release.bundle()
    await import(pathToFileURL(path.join(release.root, 'main.mjs')).href)
    assert.equal(globalThis.bundlerError.name, 'MadeError')
    delete globalThis.bundlerError
})

test('CSS keeps embedded SVG masks and checks local asset paths', async (t) => {
    const makeStyles = (url) =>
        makeRelease(t, {
            'index.html': PAGE,
            'classic.mjs': '',
            'style.css': `.icon { mask-image: url("${url}"); }`,
            'main.mjs': 'globalThis.ready = true'
        })
    const release = await makeStyles('data:image/svg+xml,%3Csvg%2F%3E')
    await release.bundle()
    assert.match(await release.read('style.css'), /data:image\/svg\+xml/u)

    const missing = await makeStyles('./missing.svg')
    await assert.rejects(missing.bundle(), /no file for \.\/missing\.svg/u)
})

test('a module that the release lacks stops the build', async (t) => {
    for (const [source, message] of [
        ["import './gone.mjs'", /no file for \.\/gone\.mjs/],
        ["import 'unknown-package'", /no file for unknown-package/],
        [
            "new Worker(new URL('./gone.worker.mjs', import.meta.url))",
            /main\.mjs loads a module that the release does not have: gone\.worker\.mjs/
        ],
        [
            `const load = (v) => import('${base}/node_modules/gone.js' + v)\nload('')`,
            /does not have: node_modules\/gone\.js/
        ]
    ]) {
        const release = await makeRelease(t, {
            'index.html': PAGE,
            'classic.mjs': '',
            'style.css': '',
            'main.mjs': source
        })
        await assert.rejects(release.bundle(), message)
    }
})

test('a script marked as inline becomes part of every page', async (t) => {
    const inline = `<script data-inline src="${base}/guard.mjs?v=1"></script>`
    const files = {
        'index.html': inline + PAGE,
        'second.html': inline,
        'classic.mjs': '',
        'style.css': '',
        'main.mjs': ''
    }
    const release = await makeRelease(t, {
        ...files,
        'guard.mjs':
            "/** Comment. */\nwindow.guard = '$& </script>'\nclass Guard {}\nnew Guard()"
    })
    const { entries } = await release.bundle()

    assert.ok(!entries.includes('guard.mjs'))
    assert.ok(!(await release.list()).includes('guard.mjs'))
    for (const page of ['index.html', 'second.html']) {
        const html = await release.read(page)
        assert.ok(!html.includes('guard.mjs'))
        assert.ok(!html.includes('Comment'))
        const [, code] = html.match(/^<script>([\s\S]*?)<\/script>/)
        const window = {}
        new Function('window', code)(window)
        assert.equal(window.guard, '$& </script>')
    }

    const broken = await makeRelease(t, files)
    await assert.rejects(broken.bundle(), /no file for .*guard\.mjs/)
})
