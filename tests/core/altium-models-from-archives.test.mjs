import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const BODY = [
    '#VRML V2.0 utf8',
    'Shape { geometry IndexedFaceSet {',
    'coord Coordinate { point [ 0 0 0, 1 0 0, 0 1 0, 0 0 1 ] }',
    'coordIndex [ 0 2 1 -1 0 1 3 -1 1 2 3 -1 2 0 3 -1 ] } }'
].join('\n')

/**
 * Builds the made-up board, whose parts name their models only by footprint.
 * @returns {ArrayBuffer} File bytes.
 */
function board() {
    return createNativePcbBuffer([
        { designator: 'U1', footprint: 'BLOCK-A' },
        { designator: 'U2', footprint: 'BLOCK-B' },
        { designator: 'U3', footprint: 'BLOCK-C' }
    ])
}

/**
 * Opens files the way the app does and keeps their models for the session.
 * @param {{ name: string, buffer: ArrayBuffer }[]} entries Chosen files.
 * @returns {Promise<{ documentModel: object, sessionAssets: object[] }>}
 */
async function open(entries) {
    const { documents, assets } = await EcadParserService.parseEntries(entries)

    return {
        documentModel: documents[0],
        sessionAssets: assets.map((asset) =>
            AppControllerParserData.buildParsedAsset(asset)
        )
    }
}

/**
 * Lists the models that a scene places.
 * @param {object} scene Scene description.
 * @returns {string[]} Designator and path of every model.
 */
function placedModels(scene) {
    return scene.components
        .filter((component) => component.externalModel)
        .map(
            (component) =>
                component.designator +
                ' ' +
                component.externalModel.relativePath
        )
        .sort()
}

test('Altium parts find their models in every folder of an archive', async () => {
    const { documentModel, sessionAssets } = await open([
        {
            name: 'pack.zip',
            buffer: FakeProjectArchives.zip({
                'made.PcbDoc': board(),
                'BLOCK-A.wrl': BODY,
                'models/deep/block-b.wrl': BODY,
                'BLOCK-C/other.wrl': BODY
            })
        }
    ])
    const scene = await EcadScene3dService.prepare(documentModel, {
        sessionAssets
    })

    // A folder with the name of a footprint is not a model of it.
    assert.deepEqual(placedModels(scene), [
        'U1 pack/BLOCK-A.wrl',
        'U2 pack/models/deep/block-b.wrl'
    ])
})

test('the exported assembly holds the models of an archive', async () => {
    const { documentModel, sessionAssets } = await open([
        {
            name: 'pack.zip',
            buffer: FakeProjectArchives.zip({
                'made.PcbDoc': board(),
                'BLOCK-A.wrl': BODY,
                'BLOCK-B.wrl': BODY
            })
        }
    ])
    const result = await new PcbAssemblyExportService().export({
        format: 'wrl',
        documentModel,
        sessionAssets
    })
    const text = new TextDecoder().decode(result.bytes)

    assert.match(text, /DEF component_U1 /u)
    assert.match(text, /DEF component_U2 /u)
    assert.doesNotMatch(text, /DEF component_U[12]_body /u)
})
