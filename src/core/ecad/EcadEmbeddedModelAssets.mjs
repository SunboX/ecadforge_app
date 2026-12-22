import { AltiumPcbModelFiles } from 'altium-toolkit/extensions'

/**
 * Finds the 3D model files that a document carries itself.
 */
export class EcadEmbeddedModelAssets {
    /** @type {WeakMap<object, object[]>} */
    static #assets = new WeakMap()

    /**
     * Lists the files in the form of session assets, under the names that the
     * CAD rows of the document state.
     * @param {object | null | undefined} documentModel Document model.
     * @returns {{ name: string, relativePath: string, format: string, text: string }[]}
     */
    static forDocument(documentModel) {
        if (!documentModel || typeof documentModel !== 'object') return []

        let assets = EcadEmbeddedModelAssets.#assets.get(documentModel)
        if (!assets) {
            assets = AltiumPcbModelFiles.list(documentModel)
            EcadEmbeddedModelAssets.#assets.set(documentModel, assets)
        }
        return assets
    }
}
