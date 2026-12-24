import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbGerberRenderSelectionModel } from '../../src/ui/PcbGerberRenderSelectionModel.mjs'
import { ViewerSidebarGerberRenderer } from '../../src/ui/ViewerSidebarGerberRenderer.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Opens a Gerber package.
 * @returns {Promise<{ documentModel: object, layerIds: (...names: string[]) => string[] }>} Package and the ids of its files by their names.
 */
const openPackage = async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.FILES
    )
    return {
        documentModel,
        layerIds: (...names) =>
            names.map((name) => FakeGerberPackage.layerId(documentModel, name))
    }
}

test('Gerber source-file controls use the files that the parser read', async () => {
    const { documentModel, layerIds } = await openPackage()

    assert.equal(
        PcbGerberRenderSelectionModel.isGerberDocument(documentModel),
        true
    )
    assert.deepEqual(
        PcbGerberRenderSelectionModel.resolveLayerIds(documentModel, []),
        layerIds('F_Cu')
    )
    const html = ViewerSidebarGerberRenderer.renderFileRows(
        { id: 'doc-1', documentModel },
        'doc-1',
        { activeView: 'pcb', gerberRenderSelections: {} }
    )
    for (const [path] of Object.entries(FakeGerberPackage.FILES)) {
        const [name] = path.split('board-')[1].split('.')
        assert.ok(html.includes(path), name)
        assert.ok(
            html.includes(`data-gerber-layer-id="${layerIds(name)}"`),
            name
        )
    }
})

test('Gerber files tell the board side that they belong to', async () => {
    const { documentModel, layerIds } = await openPackage()

    for (const [side, ...names] of [
        ['top', 'F_Cu'],
        ['top', 'F_Mask', 'F_Paste', 'F_SilkS'],
        ['bottom', 'B_Cu'],
        ['bottom', 'B_Mask', 'B_Paste', 'B_SilkS'],
        // An outline and drills go through the board.
        ['bottom', 'B_Cu', 'Edge_Cuts', 'PTH'],
        ['', 'Edge_Cuts', 'PTH', 'NPTH'],
        ['', 'F_Cu', 'B_Cu'],
        ['']
    ]) {
        assert.equal(
            PcbGerberRenderSelectionModel.resolveSide(
                documentModel,
                layerIds(...names)
            ),
            side,
            names.join(' ')
        )
    }
})
