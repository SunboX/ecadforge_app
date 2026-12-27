import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync } from 'fflate'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { AppControllerLocalFileParserFiles } from '../../src/AppControllerLocalFileParserFiles.mjs'
import { GitHubParsePlan } from '../../src/GitHubParsePlan.mjs'
import { GitHubSourceLoader } from '../../src/GitHubSourceLoader.mjs'
import { EcadFormatRegistry } from '../../src/core/ecad/EcadFormatRegistry.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'

const ENCODER = new TextEncoder()
const FOLDER = 'https://raw.githubusercontent.com/a/b/main/design/'
const WORKSHEET = 'forms/a b.kicad_wks'
const SCHEMATIC =
    '(kicad_sch (version 20230121) (generator "fake") (paper "A4") (lib_symbols))'

/**
 * Makes a project with an explicitly chosen drawing sheet.
 * @param {string} [path] Reference in the project.
 * @returns {string} Project JSON.
 */
function project(path = '${KIPRJMOD}/' + WORKSHEET) {
    return JSON.stringify({ schematic: { page_layout_descr_file: path } })
}

/**
 * Checks the first drawing and the finished document use the same worksheet.
 * @param {object[]} entries Project files sent to the parser.
 * @returns {Promise<object>} The schematic's sheet.
 */
async function sheetOf(entries) {
    let early
    const result = await EcadParserService.parseEntries(entries, {
        worker: false,
        firstDocument: {
            select(outlines) {
                assert.deepEqual(
                    outlines.map((item) => item.kind),
                    ['schematic']
                )
                return outlines[0].fileName
            },
            onNativeModel(native) {
                early = native.schematic.sheet
            }
        }
    })
    assert.equal(result.documents.length, 1)
    const sheet = KicadExtensionResolver.nativeModel(result.documents[0])
        .schematic.sheet
    assert.ok(early)
    assert.deepEqual(early.worksheet, sheet.worksheet)
    assert.equal(early.titleBlockOn, sheet.titleBlockOn)
    return sheet
}

test('a project folder and its ZIP use the selected blank worksheet without a separate tab', async () => {
    const files = {
        ['p/' + WORKSHEET]: '(kicad_wks (version 20231118))',
        'p/card.kicad_sch': SCHEMATIC,
        'p/card.kicad_pro': project(),
        'p/unrelated.kicad_wks': '(kicad_wks (rect (start 1 1) (end 2 2)))'
    }
    const selection = Object.entries(files).map(([path, text]) => ({
        name: path.split('/').at(-1),
        webkitRelativePath: path,
        arrayBuffer: async () => ENCODER.encode(text).buffer
    }))
    const entries = await AppControllerLocalFileParserFiles.read(
        selection.filter((file) =>
            EcadFormatRegistry.isNativeDocument(file.name)
        ),
        selection.filter((file) =>
            EcadFormatRegistry.isCompanionAsset(file.name)
        )
    )
    const packed = zipSync(
        Object.fromEntries(
            Object.entries(files).map(([path, text]) => [
                path,
                ENCODER.encode(text)
            ])
        )
    )
    for (const batch of [
        entries,
        [{ name: 'folder.zip', buffer: packed.buffer }]
    ]) {
        const sheet = await sheetOf(batch)
        assert.ok(sheet.worksheet.fileName.endsWith('p/' + WORKSHEET))
        assert.equal(sheet.borderOn, false)
        assert.equal(sheet.titleBlockOn, false)
    }
})

/**
 * Serves project files from memory and records all requests.
 * @param {Record<string, string>} files Raw file responses by path.
 * @returns {{loader: GitHubSourceLoader, requests: string[]}} Project source.
 */
function hosted(files) {
    const requests = []
    const loader = new GitHubSourceLoader({
        async fetcher(url) {
            requests.push(url)
            const text = files[decodeURIComponent(url.slice(FOLDER.length))]
            return text ? new Response(text) : new Response('', { status: 404 })
        }
    })
    return { loader, requests }
}

test('a Git project loads its layout once for a prioritized or deferred schematic', async () => {
    for (const preferredDocument of ['card.kicad_sch', 'card.kicad_pcb']) {
        const { loader, requests } = hosted({
            'card.kicad_pro': project(),
            'card.kicad_sch': SCHEMATIC,
            'card.kicad_pcb': '(kicad_pcb)',
            [WORKSHEET]: '(kicad_wks (tbtext "A" (pos 1 2)))'
        })
        const source = await loader.loadUrl(FOLDER + 'card.kicad_pro', {
            preferredDocument
        })
        const plan = GitHubParsePlan.build(source.entries, preferredDocument)
        assert.deepEqual(plan.deferredEntries, [])
        const deferred = await source.deferredSource
        const sheet = await sheetOf(
            preferredDocument === 'card.kicad_sch'
                ? plan.initialEntries
                : deferred.entries
        )
        assert.equal(sheet.worksheet.fileName, WORKSHEET)
        assert.equal(sheet.worksheet.summary.textCount, 1)
        assert.equal(
            requests.filter((url) => url === FOLDER + 'forms/a%20b.kicad_wks')
                .length,
            1
        )
    }
})

for (const preferredView of ['schematic', 'pcb']) {
    test(`a ${preferredView} link keeps the KiCad layout with the sheet and the model reference with the board`, async () => {
        const { loader, requests } = hosted({
            'card.kicad_pro': project(),
            'card.kicad_sch': SCHEMATIC,
            'card.kicad_pcb': '(kicad_pcb (footprint "A" (model "body.step")))',
            [WORKSHEET]: '(kicad_wks (tbtext "A" (pos 1 2)))',
            'body.step': 'model'
        })
        const first = await loader.loadGitHubPath(
            'a/b/design/card.kicad_pro',
            'main',
            { preferredView }
        )
        assert.deepEqual(first.assets, [])
        const rest = await first.deferredSource
        const boardFirst = preferredView === 'pcb'
        const [board, sheet] = boardFirst ? [first, rest] : [rest, first]
        assert.equal(
            (await sheetOf(sheet.entries)).worksheet.fileName,
            WORKSHEET
        )
        assert.deepEqual(
            board.entries.map(({ name }) => name),
            boardFirst
                ? ['card.kicad_pro', 'card.kicad_pcb']
                : ['card.kicad_pro', WORKSHEET, 'card.kicad_pcb']
        )
        assert.equal(board.modelReferences.length, 1)
        assert.deepEqual(rest.modelReferences, board.modelReferences)
        assert.equal(rest.assets[0].name, 'body.step')
        assert.deepEqual(
            requests.sort(),
            [
                FOLDER + 'card.kicad_pro',
                FOLDER + 'card.kicad_sch',
                FOLDER + 'card.kicad_pcb',
                FOLDER + 'forms/a%20b.kicad_wks',
                'https://api.github.com/repos/a/b/contents/design?ref=main',
                FOLDER + 'body.step'
            ].sort()
        )
    })
}

test('a PCB view falls back to sheets when the optional KiCad board is absent', async () => {
    const { loader, requests } = hosted({
        'card.kicad_pro': project(),
        'card.kicad_sch': SCHEMATIC,
        [WORKSHEET]: '(kicad_wks (version 20231118))'
    })
    const source = await loader.loadUrl(FOLDER + 'card.kicad_pro', {
        preferredView: 'pcb'
    })
    assert.equal((await sheetOf(source.entries)).borderOn, false)
    assert.equal(source.deferredSource, undefined)
    assert.equal(requests.length, 4)
})

test('a schematic-only project never queues a batch containing only project context', async () => {
    for (const preferredDocument of ['card.kicad_sch', 'card.kicad_pcb']) {
        const { loader } = hosted({
            'card.kicad_pro': project(),
            'card.kicad_sch': SCHEMATIC,
            [WORKSHEET]: '(kicad_wks (version 20231118))'
        })
        const source = await loader.loadUrl(FOLDER + 'card.kicad_pro', {
            preferredDocument
        })
        assert.equal((await sheetOf(source.entries)).borderOn, false)
        assert.deepEqual((await source.deferredSource).entries, [])
    }
})

test('Git opens schematic-only projects with missing layouts and does not request paths outside the repository', async () => {
    for (const path of [
        'missing.kicad_wks',
        '../../x.kicad_wks',
        'https://example.invalid/x.kicad_wks'
    ]) {
        const { loader, requests } = hosted({
            'card.kicad_pro': project(path),
            'card.kicad_sch': SCHEMATIC
        })
        const source = await loader.loadUrl(FOLDER + 'card.kicad_pro')
        const sheet = await sheetOf(source.entries)
        assert.equal(sheet.worksheet, undefined)
        assert.equal(sheet.titleBlockOn, true)
        assert.deepEqual(
            requests.filter((url) => url.endsWith('.kicad_wks')),
            path === 'missing.kicad_wks' ? [FOLDER + path] : []
        )
    }
})
