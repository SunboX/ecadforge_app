import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadEmbeddedModelAssets } from '../../src/core/ecad/EcadEmbeddedModelAssets.mjs'
import { EcadMissingModelSearchService } from '../../src/core/ecad/EcadMissingModelSearchService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MODEL_NAME = 'body.step'
const STEP = 'ISO-10303-21;\nHEADER;'

/**
 * Builds a fake Altium board with one part whose model is in the board file.
 * @param {{ layer?: string, files?: object[] }} [options] Side of the part and files in the board.
 * @returns {object} Canonical document.
 */
function createBoard({
    layer = 'top',
    files = [{ name: 'body.step', checksum: 1 }]
} = {}) {
    return {
        schema: 'ecad-toolkit.document.v1',
        source: {
            format: 'altium',
            fileType: 'pcbdoc',
            fileName: 'made.PcbDoc'
        },
        model: [
            {
                type: 'source_project_metadata',
                name: 'made',
                software_used_string: 'Altium Designer'
            },
            {
                type: 'source_component',
                source_component_id: 'source_u1',
                name: 'U1',
                ftype: 'simple_chip',
                footprint: 'LAND'
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'pcb_u1',
                source_component_id: 'source_u1',
                center: { x: 40, y: 30 },
                width: 5,
                height: 3,
                rotation: 90,
                layer
            },
            {
                type: 'pcb_smtpad',
                pcb_smtpad_id: 'pad_1',
                pcb_component_id: 'pcb_u1',
                layer,
                shape: 'rect',
                x: 41,
                y: 30,
                width: 1,
                height: 1,
                port_hints: ['1']
            },
            {
                type: 'cad_component',
                cad_component_id: 'cad_u1',
                pcb_component_id: 'pcb_u1',
                source_component_id: 'source_u1',
                layer,
                position: { x: 40, y: 30, z: 0.8 },
                rotation: { x: 0, y: 0, z: 90 },
                model_step_url: MODEL_NAME,
                model_asset: {
                    project_relative_path: MODEL_NAME,
                    url: MODEL_NAME,
                    mimetype: 'model/step'
                },
                model_offset: { x: 1, y: 2, z: 0.5 },
                model_rotation: { x: -90, y: 0, z: 30 }
            }
        ],
        assets: [],
        diagnostics: [],
        extensions: {
            altium: {
                native: {
                    pcb: {
                        embeddedModels: files.map((file) => ({
                            id: 'M1',
                            format: 'step',
                            payloadText: STEP,
                            ...file
                        }))
                    }
                }
            }
        }
    }
}

/**
 * Exports the part of a fake board for KiCad.
 * @param {object} documentModel Canonical document.
 * @param {object[]} [sessionAssets] Companion files of the session.
 * @returns {Promise<{ result: object, models: Array[] }>}
 */
async function exportPart(documentModel, sessionAssets = []) {
    const result = await FakePartDocuments.export(
        'kicad',
        [{ id: 'made', documentModel }],
        { options: { sessionAssets } }
    )
    return {
        result,
        models: SExpressionTree.children(
            result.tree('kicad/LAND.kicad_mod'),
            'model'
        )
    }
}

/**
 * Runs the search for missing models and lists what it asked for.
 * @param {object} documentModel Canonical document.
 * @param {object[]} [sessionAssets] Companion files of the session.
 * @returns {Promise<string[]>} Paths of the wanted models.
 */
async function searchedPaths(documentModel, sessionAssets = []) {
    const wanted = []
    const service = new EcadMissingModelSearchService({
        client: {
            fetchComponentModel: async ({ modelPath }) => {
                wanted.push(modelPath)
                return null
            }
        }
    })
    await service.resolveSessionAssets(documentModel, {
        enabled: true,
        sessionAssets
    })
    return wanted
}

test('files in a board are listed once and only for boards that have some', () => {
    const board = createBoard()

    assert.deepEqual(
        EcadEmbeddedModelAssets.forDocument(board).map(
            ({ name, format, text }) => [name, format, text]
        ),
        [['body.step', 'step', STEP]]
    )
    assert.equal(
        EcadEmbeddedModelAssets.forDocument(board),
        EcadEmbeddedModelAssets.forDocument(board)
    )
    for (const other of [null, undefined, {}, { kind: 'pcb', pcb: {} }]) {
        assert.deepEqual(EcadEmbeddedModelAssets.forDocument(other), [])
    }
})

test('a part takes its model out of the board file', async () => {
    const { result, models } = await exportPart(createBoard())

    assert.equal(result.manifest.status.model3d, 'exported')
    assert.equal(result.text('models/LAND.step'), STEP)
    assert.deepEqual(
        models.map((model) => model[1]),
        ['../models/LAND.step']
    )
    assert.equal(
        result.manifest.diagnostics.some(
            ({ code }) => code === 'selected_part_model_asset_missing'
        ),
        false
    )
})

test('a model that is nowhere is still reported', async () => {
    const { result, models } = await exportPart(createBoard({ files: [] }))

    assert.deepEqual(models, [])
    assert.ok(
        result.manifest.diagnostics.some(
            ({ code }) => code === 'selected_part_model_asset_missing'
        )
    )
})

test('models of Altium boards follow the pads on both sides', async () => {
    const field = (model, name) =>
        SExpressionTree.child(SExpressionTree.child(model, name), 'xyz').slice(
            1
        )
    const [top] = (await exportPart(createBoard())).models
    const [bottom] = (await exportPart(createBoard({ layer: 'bottom' }))).models

    assert.deepEqual(field(top, 'offset'), [1, 2, 0.5])
    assert.deepEqual(field(top, 'rotate'), [-90, 0, 30])
    // The app turns a footprint back around the other axis than KiCad.
    assert.deepEqual(field(bottom, 'offset'), [-1, -2, 0.5])
    assert.deepEqual(field(bottom, 'rotate'), [-90, 0, 210])
})

test('the search asks for no model that the board file holds', async () => {
    assert.deepEqual(await searchedPaths(createBoard()), [])
    assert.deepEqual(await searchedPaths(createBoard({ files: [] })), [
        'body.step'
    ])
    assert.deepEqual(
        await searchedPaths(
            createBoard({ files: [{ name: 'other.step', checksum: 1 }] })
        ),
        ['body.step']
    )
    // A companion file of the same name changes nothing.
    assert.deepEqual(
        await searchedPaths(createBoard(), [
            { name: 'body.step', relativePath: 'body.step' }
        ]),
        []
    )
})
