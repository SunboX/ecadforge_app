import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const RED = 'newmtl body\nKd 0.8 0.2 0.1\n'
const BLUE = 'newmtl body\nKd 0.1 0.4 0.9\n'
const FORMATS = ['kicad', 'altium', 'circuitjson']

/**
 * Writes a made-up OBJ body.
 * @param {string} statement Line that names its material files.
 * @param {number} [width] Width of the body.
 * @returns {string} File text.
 */
function body(statement, width = 4) {
    return [
        statement,
        'v 0 0 0',
        `v ${width} 0 0`,
        'v 0 2 0',
        'v 0 0 3',
        'usemtl body',
        'f 1 3 2',
        'f 1 2 4',
        'f 2 3 4',
        'f 3 1 4',
        ''
    ].join('\n')
}

/**
 * Opens a board whose part shows models, and exports the part.
 * @param {string[]} models Paths of the models as the footprint states them.
 * @param {Record<string, string | Uint8Array>} files Files beside the board.
 * @param {string} [format] Target format.
 * @returns {Promise<{ files: Record<string, Uint8Array>, manifest: object }>}
 */
async function exportPart(models, files, format = 'altium') {
    const more = models
        .map(
            (path) =>
                `(model "${path}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))`
        )
        .join(' ')
    const board = FakePartDocuments.board([
        FakePartDocuments.footprint({ more })
    ])
    const { documents, assets } = await EcadParserService.parseEntries(
        Object.entries({ 'board.kicad_pcb': board, ...files }).map(
            ([name, content]) => ({
                name,
                buffer: new Uint8Array(
                    typeof content === 'string'
                        ? new TextEncoder().encode(content)
                        : content
                ).buffer
            })
        ),
        { worker: false }
    )
    const { archiveBytes, manifest } =
        await new SelectedPartExportService().export({
            format,
            documentModel: documents[0],
            documents: [{ documentModel: documents[0] }],
            selectedComponentKey: 'U1',
            sessionAssets: assets.map((asset) =>
                AppControllerParserData.buildParsedAsset(asset)
            )
        })

    return { files: unzipSync(archiveBytes), manifest }
}

/**
 * Lists the texts of the files whose names end in one of the endings.
 * @param {Record<string, Uint8Array>} files Files of an archive.
 * @param {RegExp} endings Endings.
 * @returns {Record<string, string>} Texts by path.
 */
function texts(files, endings) {
    return Object.fromEntries(
        Object.entries(files)
            .filter(([path]) => endings.test(path))
            .map(([path, bytes]) => [path, new TextDecoder().decode(bytes)])
    )
}

/**
 * Lists the warnings about material files.
 * @param {object} manifest Manifest of an archive.
 * @returns {string[]} Messages.
 */
function warnings(manifest) {
    return manifest.diagnostics
        .filter(({ code }) => code === 'selected_part_model_material_missing')
        .map(({ message }) => message)
}

for (const format of FORMATS) {
    test(`a part for ${format} has the material file beside every copy of its OBJ model`, async () => {
        const model = body('mtllib body.mtl')
        const { files, manifest } = await exportPart(
            ['${KIPRJMOD}/models/first/body.obj'],
            {
                'models/other/body.mtl': BLUE,
                'models/first/body.obj': model,
                'models/first/body.mtl': RED
            },
            format
        )
        const folders =
            format === 'kicad'
                ? ['kicad/project/models/', 'models/']
                : ['models/']

        assert.deepEqual(
            texts(files, /\.(?:obj|mtl)$/u),
            Object.fromEntries(
                folders.flatMap((folder) => [
                    [folder + 'body.mtl', RED],
                    [folder + 'LAND.obj', model]
                ])
            )
        )
        for (const folder of folders) {
            assert.ok(manifest.files.includes(folder + 'body.mtl'))
        }
        assert.deepEqual(warnings(manifest), [])
    })
}

test('material files of one name from different folders stay apart', async () => {
    const { files } = await exportPart(
        ['models/first/a.obj', 'models/second/b.obj', 'models/second/c.obj'],
        {
            'models/first/a.obj': body('mtllib body.mtl', 4),
            'models/first/body.mtl': RED,
            'models/second/b.obj': body('mtllib Body.mtl # colors\r', 5),
            'models/second/c.obj': body('mtllib ./Body.mtl', 6),
            'models/second/Body.mtl': BLUE
        }
    )

    assert.deepEqual(texts(files, /\.(?:obj|mtl)$/u), {
        'models/LAND.obj': body('mtllib body.mtl', 4),
        'models/LAND-2.obj': body('mtllib Body-2.mtl # colors\r', 5),
        'models/LAND-3.obj': body('mtllib Body-2.mtl', 6),
        'models/body.mtl': RED,
        'models/Body-2.mtl': BLUE
    })
})

test('a model names the material file beside it, whatever folder it stated', async () => {
    const { files } = await exportPart(['models/body.obj'], {
        'models/body.obj': body(
            'mtllib ../colors/red.mtl sub\\blue.mtl gone.mtl'
        ),
        'colors/red.mtl': RED,
        'models/sub/blue.mtl': BLUE
    })

    assert.deepEqual(texts(files, /\.(?:obj|mtl)$/u), {
        'models/LAND.obj': body('mtllib red.mtl blue.mtl gone.mtl'),
        'models/red.mtl': RED,
        'models/blue.mtl': BLUE
    })
})

test('names with spaces are one material file', async () => {
    const model = body('mtllib my colors.mtl')
    const { files } = await exportPart(['models/body.obj'], {
        'models/body.obj': model,
        'models/my colors.mtl': RED
    })

    assert.deepEqual(texts(files, /\.(?:obj|mtl)$/u), {
        'models/LAND.obj': model,
        'models/my colors.mtl': RED
    })
})

test('bytes of a model outside the changed line stay as they are', async () => {
    const head = Uint8Array.of(0x23, 0x20, 0xe4, 0xff, 0x0a)
    const text = new TextEncoder().encode(body('mtllib colors/body.mtl'))
    const { files } = await exportPart(['models/body.obj'], {
        'models/body.obj': Uint8Array.of(...head, ...text),
        'models/colors/body.mtl': RED
    })

    assert.deepEqual(
        [...files['models/LAND.obj']],
        [...head, ...new TextEncoder().encode(body('mtllib body.mtl'))]
    )
})

test('the manifest names a material file that is not open', async () => {
    const model = body('mtllib body.mtl')
    const { files, manifest } = await exportPart(['models/first/body.obj'], {
        'models/first/body.obj': model,
        'models/other/body.mtl': RED
    })

    assert.deepEqual(texts(files, /\.(?:obj|mtl)$/u), {
        'models/LAND.obj': model
    })
    assert.deepEqual(warnings(manifest), [
        'No session asset was found for material file body.mtl of 3D model body.obj.'
    ])
})

test('models of one name from different folders are not mixed up', async () => {
    const { files } = await exportPart(
        [
            '${KIPRJMOD}/models/second/body.step',
            '/made/up/models/first/body.step'
        ],
        {
            'models/first/body.step': 'first',
            'models/second/body.step': 'second'
        }
    )

    assert.deepEqual(texts(files, /models\/.*\.step$/u), {
        'models/LAND.step': 'second',
        'models/LAND-2.step': 'first'
    })
})
