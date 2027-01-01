import {
    CircuitJsonCadModelAssetResolver,
    CircuitJsonLeftoverModelRows
} from 'pcb-scene3d-viewer/scene3d'

/**
 * Keeps 3D models out of exported parts that the 3D view does not show either.
 * Footprints often still name a model of an earlier version beside the right
 * one. Exported files would hold the same model twice, one of them turned or
 * moved.
 */
export class SelectedPartLeftoverModels {
    /**
     * Returns the part without the model rows that another row replaces.
     * @param {{ rows?: { board?: { elements: object[] } | null }, footprint?: { models?: object[] } }} selectedPart Selected part data.
     * @param {object[]} embeddedAssets Model files that the document carries.
     * @param {object[]} sessionAssets Companion assets of the session.
     * @returns {object} The same part when every model row counts.
     */
    static omit(selectedPart, embeddedAssets, sessionAssets) {
        const board = selectedPart?.rows?.board
        const models = selectedPart?.footprint?.models || []
        if (!board || models.length < 2) return selectedPart

        const { modelRowMatcher } =
            CircuitJsonCadModelAssetResolver.withSessionAssetResolver(
                { sessionAssets },
                embeddedAssets
            )
        const leftovers = CircuitJsonLeftoverModelRows.find(
            [...new Set(models.map((model) => model.raw))],
            modelRowMatcher
        )
        if (!leftovers.size) return selectedPart

        return {
            ...selectedPart,
            footprint: {
                ...selectedPart.footprint,
                models: models.filter((model) => !leftovers.has(model.raw))
            },
            rows: {
                ...selectedPart.rows,
                board: {
                    ...board,
                    elements: board.elements.filter(
                        (element) => !leftovers.has(element)
                    )
                }
            }
        }
    }
}
