import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadMissingModelSearchService } from '../../src/core/ecad/EcadMissingModelSearchService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'

const fileName = 'Neutral_Body.step'
const libraryPath = 'Group_A.3dshapes/' + fileName
const root = '${KICAD10_3DMODEL_DIR}/'
const authoredPath = root + libraryPath
const otherPath = root + 'Group_B.3dshapes/' + fileName

/**
 * Places one component per model reference on a small CircuitJSON board.
 * @param {string[]} paths Authored library model paths.
 * @returns {object[]}
 */
function board(paths) {
    const rows = [
        {
            type: 'pcb_board',
            pcb_board_id: 'board',
            center: { x: 0, y: 0 },
            width: 20,
            height: 10
        }
    ]
    paths.forEach((path, index) => {
        const sourceId = 'source_' + index
        const pcbId = 'pcb_' + index
        const center = { x: 3 * index, y: 0 }
        rows.push(
            {
                type: 'source_component',
                source_component_id: sourceId,
                name: 'U' + (index + 1),
                ftype: 'simple_chip'
            },
            {
                type: 'pcb_component',
                pcb_component_id: pcbId,
                source_component_id: sourceId,
                center,
                layer: 'top',
                width: 2,
                height: 1
            },
            {
                type: 'cad_component',
                cad_component_id: 'cad_' + index,
                pcb_component_id: pcbId,
                source_component_id: sourceId,
                position: { ...center, z: 0.8 },
                model_step_url: path,
                model_asset: {
                    project_relative_path: path,
                    url: path,
                    mimetype: 'model/step'
                }
            }
        )
    })
    return Object.assign(rows, {
        sourceFormat: 'circuitjson',
        kind: 'pcb',
        fileName: 'board.json'
    })
}

/**
 * Provides distinct downloads and resolves the actual files used by the viewer.
 * @param {string[]} paths Model references, in placement order.
 * @returns {object}
 */
function session(paths) {
    const documentModel = board(paths)
    const requests = []
    const service = new EcadMissingModelSearchService({
        client: {
            /** Records the requested reference and returns a distinct file. */
            async fetchComponentModel({ modelPath }) {
                requests.push(modelPath)
                return {
                    name: 'Alternative.step',
                    format: 'step',
                    bytes: new Uint8Array([requests.length])
                }
            }
        }
    })
    return {
        requests,
        /** Runs the same search and scene preparation as the 3D view. */
        async resolve(sessionAssets, enabled = true) {
            const assets = await service.resolveSessionAssets(documentModel, {
                sessionAssets,
                enabled
            })
            const scene = await EcadScene3dService.prepare(documentModel, {
                sessionAssets: assets
            })
            return {
                assets,
                models: scene.externalPlacements.map((row) => row.externalModel)
            }
        }
    }
}

/**
 * Supplies a model as a separate file or as a member of an opened folder.
 * @param {string} relativePath Local path.
 * @returns {object}
 */
function original(relativePath) {
    return {
        name: fileName,
        relativePath,
        file: new Uint8Array([42]),
        format: 'step'
    }
}

for (const [kind, path] of [
    ['a loose file', fileName],
    ['a library folder', libraryPath],
    ['an exact path', authoredPath]
]) {
    test(`An original from ${kind} prevents lookup for all placements`, async () => {
        const { requests, resolve } = session([authoredPath, authoredPath])
        const local = original(path)
        const { models } = await resolve([local])

        assert.deepEqual(requests, [])
        assert.equal(models.length, 2)
        for (const model of models) assert.equal(model.file, local.file)
    })

    test(`An original from ${kind} supersedes a cached download with search on or off`, async () => {
        const { requests, resolve } = session([authoredPath, authoredPath])
        const { assets, models } = await resolve([])
        assert.equal(assets.length, 1)
        assert.equal(models.length, 2)
        for (const model of models) assert.equal(model.file, assets[0].file)

        const local = original(path)
        // The user can also add a model while a network request is in flight.
        for (const merged of [
            AppControllerParserData.mergeSessionAssets(assets, [local]),
            AppControllerParserData.mergeSessionAssets([local], assets)
        ]) {
            for (const enabled of [true, false]) {
                const result = await resolve(merged, enabled)
                assert.equal(result.models.length, 2)
                for (const model of result.models) {
                    assert.equal(model.file, local.file)
                    assert.notEqual(model.source, 'model-search')
                }
            }
        }
        assert.deepEqual(requests, [authoredPath])
    })
}

test('A file in an unrelated folder cannot claim a library reference by name', async () => {
    const { requests, resolve } = session([authoredPath])
    const local = original('Group_B.3dshapes/' + fileName)
    const { models } = await resolve([local])
    assert.deepEqual(requests, [authoredPath])
    assert.equal(models[0].source, 'model-search')
    assert.notEqual(models[0].file, local.file)
})

test('Two different loose files with the same name are ambiguous', async () => {
    const { requests, resolve } = session([authoredPath])
    const other = { ...original(fileName), file: new Uint8Array([43]) }
    const { models } = await resolve([original(fileName), other])
    assert.deepEqual(requests, [authoredPath])
    assert.equal(models[0].source, 'model-search')
})

test('A loose file cannot identify two distinct library references with the same name', async () => {
    const { requests, resolve } = session([authoredPath, otherPath])
    const { models } = await resolve([original(fileName)])
    assert.deepEqual(requests, [authoredPath, otherPath])
    assert.equal(models.length, 2)
    for (const model of models) assert.equal(model.source, 'model-search')
    assert.notEqual(models[0].file, models[1].file)
})

test('Opening one library folder leaves the other same-named download in use', async () => {
    const { requests, resolve } = session([authoredPath, otherPath])
    const cached = await resolve([])
    const local = original(libraryPath)
    const { models } = await resolve([...cached.assets, local])
    assert.equal(models[0].file, local.file)
    assert.equal(models[1].file, cached.models[1].file)
    assert.equal(models[1].source, 'model-search')
    assert.deepEqual(requests, [authoredPath, otherPath])
})

test('Each model on a shared footprint keeps its own source', async () => {
    const documentModel = board([authoredPath])
    documentModel.push({
        ...documentModel.at(-1),
        cad_component_id: 'cad_second',
        model_step_url: otherPath,
        model_asset: {
            project_relative_path: otherPath,
            url: otherPath,
            mimetype: 'model/step'
        }
    })
    const requests = []
    const service = new EcadMissingModelSearchService({
        client: {
            /** Records any attempted external model lookup. */
            async fetchComponentModel({ modelPath }) {
                requests.push(modelPath)
                return null
            }
        }
    })
    await service.resolveSessionAssets(documentModel, {
        sessionAssets: [original(libraryPath)],
        enabled: true
    })
    assert.deepEqual(requests, [otherPath])
})

test('A drill without contacts only looks up explicitly assigned models', async () => {
    const documentModel = board([authoredPath, '', ''])
    for (const row of documentModel) {
        if (row.type === 'source_component')
            row.footprint = 'Neutral_' + row.name
    }
    for (let i = 0; i < 3; i++) {
        documentModel.push({
            type: 'pcb_hole',
            pcb_hole_id: 'hole_' + i,
            pcb_component_id: 'pcb_' + i,
            x: i * 3,
            y: 0,
            hole_diameter: 1,
            hole_shape: 'circle'
        })
    }
    documentModel.push({
        type: 'pcb_smtpad',
        pcb_smtpad_id: 'pad',
        pcb_component_id: 'pcb_2',
        x: 7,
        y: 0,
        layer: 'top',
        width: 1,
        height: 1,
        shape: 'rect'
    })
    const requests = []
    const service = new EcadMissingModelSearchService({
        client: {
            /** Records footprints selected for online lookup. */
            async fetchComponentModel({ designator }) {
                requests.push(designator)
                return null
            }
        }
    })
    await service.resolveSessionAssets(documentModel, { enabled: true })
    assert.deepEqual(requests, ['U1', 'U3'])
})
