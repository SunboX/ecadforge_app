import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { zipSync } from 'fflate'
import { AppControllerLocalFileParserFiles } from '../../src/AppControllerLocalFileParserFiles.mjs'
import { GitHubParsePlan } from '../../src/GitHubParsePlan.mjs'
import { GitHubSourceLoader } from '../../src/GitHubSourceLoader.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { LocalFileSelectionCollector } from '../../src/ui/LocalFileSelectionCollector.mjs'

const REPO = 'https://raw.githubusercontent.com/a/b/refs/heads/stable/'
const PROJECT = 'unit.kicad_pro'
const ROOT = 'main.kicad_sch'
const CHILD = 'sub/main.kicad_sch'
const EMBED = 'kicad-embed://frame.kicad_wks'
const WKS = '(kicad_wks (version 20231118) (tbtext "Project" (pos 5 5)))'
const SCH =
    '(kicad_sch (version 20260306) (generator example) (paper "A4") (lib_symbols)'

/** @param {string} path Layout reference. @param {string} [root] Declared root file. @returns {string} Test project. */
function project(path, root = 'unit.kicad_sch') {
    return JSON.stringify({
        schematic: {
            page_layout_descr_file: path,
            top_level_sheets: [{ filename: root }]
        }
    })
}

/** @returns {Record<string, string>} Test project with a single raw Zstandard block in its root. */
function embeddedFiles() {
    const bytes = Buffer.from(WKS)
    const block = bytes.length * 8 + 1
    const encoded = Buffer.from([
        0x28,
        0xb5,
        0x2f,
        0xfd,
        0x20,
        bytes.length,
        block & 255,
        block >> 8,
        0,
        ...bytes
    ]).toString('base64')
    const checksum = createHash('sha256').update(bytes).digest('hex')
    return {
        [PROJECT]: project(EMBED, ROOT),
        [CHILD]: SCH + ')',
        [ROOT]:
            SCH +
            ` (sheet (at 4 5) (size 7 11) (uuid "u")
            (property "Sheetname" "Part") (property "Sheetfile" "${CHILD}"))
            (embedded_files (file (name "frame.kicad_wks") (type worksheet)
                (data |${encoded}|) (checksum "${checksum}"))))`
    }
}

/** @param {object[]} entries Parser files. @param {string} selected Preferred sheet. @returns {Promise<string>} First layout filename. */
async function firstLayout(entries, selected) {
    const seen = []
    await EcadParserService.parseEntries(entries, {
        worker: false,
        firstDocument: {
            /** @returns {string} Requested document. */
            select() {
                return selected
            },
            /** @param {object} native Early model. @param {string} path Early document name. */
            onNativeModel(native, path) {
                const worksheet = native.schematic.sheet.worksheet
                seen.push({
                    path,
                    file: worksheet?.fileName,
                    text: worksheet?.texts[0]?.text
                })
            }
        }
    })
    assert.deepEqual(
        seen.map(({ path, text }) => [path, text]),
        [[selected, 'Project']]
    )
    return seen[0].file
}

/** @param {Record<string, string>} responses Files by URL. @returns {object} Mock source with its request log. */
function hosted(responses) {
    const requests = []
    const loader = new GitHubSourceLoader({
        /** @param {string} url Requested endpoint. @param {object} [init] Fetch settings. @returns {Promise<Response>} Response. */
        async fetcher(url, init) {
            requests.push({ url, redirect: init?.redirect })
            return responses[url]
                ? new Response(responses[url])
                : new Response('', { status: 404 })
        }
    })
    return { loader, requests }
}

test('GitHub and GitLab resolve parent worksheets from the same repository and revision', async () => {
    const api = 'https://gitlab.com/api/v4/projects/a%2Fb%2Fc/repository/files/'
    for (const gitlab of [false, true]) {
        const url = gitlab
            ? 'https://gitlab.com/a/b/c/-/blob/stable%2Fv1/design/' + PROJECT
            : REPO + 'design/' + PROJECT
        /** @param {string} path Repository-relative file. @returns {string} Raw request URL. */
        const raw = (path) =>
            gitlab
                ? api + encodeURIComponent(path) + '/raw?ref=stable%2Fv1'
                : REPO + path.replaceAll(' ', '%20')
        const layout = 'templates/a b.kicad_wks'
        const selected = 'design/unit.kicad_sch'
        const { loader, requests } = hosted({
            [raw('design/' + PROJECT)]: project('../' + layout),
            [raw(selected)]: SCH + ')',
            [raw(layout)]: WKS
        })
        const source = await loader.loadUrl(url, {
            preferredDocument: 'unit.kicad_sch'
        })
        assert.equal(await firstLayout(source.entries, selected), layout)
        assert.deepEqual((await source.deferredSource).entries, [])
        assert.deepEqual(
            requests.map((req) => req.url),
            [
                'design/' + PROJECT,
                selected,
                layout,
                'design/unit.kicad_pcb'
            ].map(raw)
        )
        assert.ok(requests.every((req) => req.redirect === 'error'))
    }
})

test('Git folder discovery pins the source to the requested repository even with an unrelated download URL', async () => {
    const base = 'https://raw.githubusercontent.com/a/b/stable/'
    const { loader, requests } = hosted({
        'https://api.github.com/rate_limit': JSON.stringify({
            resources: { core: { remaining: 60 } }
        }),
        'https://api.github.com/repos/a/b/contents/design?ref=stable':
            JSON.stringify([
                {
                    name: PROJECT,
                    type: 'file',
                    download_url: 'https://example.invalid/' + PROJECT
                }
            ]),
        [base + 'design/' + PROJECT]: project('../frame.kicad_wks'),
        [base + 'design/unit.kicad_sch']: SCH + ')',
        [base + 'frame.kicad_wks']: WKS
    })
    const source = await loader.loadUrl(
        'https://github.com/a/b/tree/stable/design'
    )
    assert.equal(
        await firstLayout(source.entries, 'design/unit.kicad_sch'),
        'frame.kicad_wks'
    )
    assert.ok(requests.slice(2).every((req) => req.url.startsWith(base)))
})

test('Git project references cannot fetch paths above the ref, URLs, absolute or encoded paths', async () => {
    for (const path of [
        '../../x',
        '../%2e%2e/x',
        '/mnt/x',
        '//outside.invalid/x',
        'https://outside.invalid/x',
        'file:///var/x',
        'C:\\folder\\x',
        '\\\\network\\x',
        '${HOME}/x'
    ]) {
        const base = REPO + 'design/'
        const { loader, requests } = hosted({
            [base + PROJECT]: project(path + '.kicad_wks'),
            [base + 'unit.kicad_sch']: SCH + ')'
        })
        await loader.loadUrl(base + PROJECT, {
            preferredDocument: path + '.kicad_sch'
        })
        assert.deepEqual(
            requests.map((req) => req.url),
            [base + PROJECT, base + 'unit.kicad_sch', base + 'unit.kicad_pcb']
        )
    }
})

test('Git keeps the root with a preferred child through both parse stages and never fetches an embedded file', async () => {
    const base = REPO + 'design/'
    const { loader, requests } = hosted(
        Object.fromEntries(
            Object.entries(embeddedFiles()).map(([path, data]) => [
                base + path,
                data
            ])
        )
    )
    const source = await loader.loadUrl(base + PROJECT, {
        preferredDocument: CHILD
    })
    const plan = GitHubParsePlan.build(source.entries, CHILD)
    assert.deepEqual(
        plan.initialEntries.map((entry) => entry.name),
        [PROJECT, CHILD, ROOT]
    )
    assert.equal(await firstLayout(plan.initialEntries, CHILD), EMBED)
    assert.deepEqual((await source.deferredSource).entries, [])
    assert.deepEqual(
        requests.map((req) => req.url),
        [PROJECT, CHILD, ROOT, 'unit.kicad_pcb'].map((path) => base + path)
    )
})

test('Local child selection reads its embedded root but skips unrelated sheets, and ZIP keeps the same layout', async () => {
    const files = embeddedFiles()
    const opened = []
    const handles = new Map(
        [PROJECT, ROOT, 'unrelated.kicad_sch'].map((name) => [
            name,
            {
                kind: 'file',
                /** @returns {Promise<File>} File in the approved folder. */
                async getFile() {
                    opened.push(name)
                    return new File([files[name]], name)
                }
            }
        ])
    )
    const child = new File([files[CHILD]], 'part.kicad_sch')
    files[ROOT] = files[ROOT].replace(CHILD, child.name)
    const selection =
        await LocalFileSelectionCollector.collectFileInputSelection([child], {
            windowRef: { showDirectoryPicker: async () => handles }
        })
    assert.deepEqual(opened, [PROJECT, ROOT])
    const entries = await AppControllerLocalFileParserFiles.read(selection, [])
    assert.equal(await firstLayout(entries, child.name), EMBED)
    files[ROOT] = files[ROOT].replace(child.name, CHILD)
    const packed = zipSync(
        Object.fromEntries(
            Object.entries(files).map(([name, data]) => [
                name,
                Buffer.from(data)
            ])
        )
    )
    assert.equal(
        await firstLayout(
            [{ name: 'set.zip', buffer: packed.buffer }],
            'set/' + CHILD
        ),
        EMBED
    )
})

test('a worksheet in Git LFS stays on the project revision through both requests', async () => {
    const path = 'forms/a.kicad_wks'
    const selected = 'design/unit.kicad_sch'
    const media =
        'https://media.githubusercontent.com/media/a/b/refs/heads/stable/' +
        path
    const pointer = [
        'version https://git-lfs.github.com/spec/v1',
        'oid sha256:' + createHash('sha256').update(WKS).digest('hex'),
        'size ' + Buffer.byteLength(WKS),
        ''
    ].join('\n')
    const { loader, requests } = hosted({
        [REPO + 'design/' + PROJECT]: project('../' + path),
        [REPO + selected]: SCH + ')',
        [REPO + path]: pointer,
        [media]: WKS
    })
    const source = await loader.loadUrl(REPO + 'design/' + PROJECT, {
        preferredDocument: 'unit.kicad_sch'
    })
    assert.equal(await firstLayout(source.entries, selected), path)
    assert.deepEqual(
        requests.filter((req) => req.url.endsWith(path)),
        [
            { url: REPO + path, redirect: 'error' },
            { url: media, redirect: 'error' }
        ]
    )
})
