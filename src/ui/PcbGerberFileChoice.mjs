import { PcbGerberRenderSelectionModel } from './PcbGerberRenderSelectionModel.mjs'

/**
 * The files of a Gerber package that a board view shows: all of them as one
 * board, or only those that were chosen.
 */
export class PcbGerberFileChoice {
    /** @type {object} */
    #documentModel

    /** @type {string[]} */
    #layerIds

    /** @type {'composite' | 'separated'} */
    #renderMode

    /**
     * @param {object} documentModel PCB document model.
     */
    constructor(documentModel) {
        this.#documentModel = documentModel
        this.#layerIds = PcbGerberRenderSelectionModel.resolveLayerIds(
            documentModel,
            []
        )
        this.#renderMode = 'composite'
    }

    /**
     * Returns whether the whole board or only the chosen files are drawn.
     * @returns {'composite' | 'separated'}
     */
    get renderMode() {
        return this.#renderMode
    }

    /**
     * Returns the source-layer ids of the chosen files.
     * @returns {string[]}
     */
    get layerIds() {
        return this.#layerIds
    }

    /**
     * Returns the source-layer id of the first chosen file.
     * @returns {string}
     */
    get layerId() {
        return this.#layerIds[0] || ''
    }

    /**
     * Returns the board side that the chosen files belong to.
     * @returns {'top' | 'bottom' | ''} Side, or an empty text when they do not belong to a single one.
     */
    get side() {
        return this.#renderMode === 'separated'
            ? PcbGerberRenderSelectionModel.resolveSide(
                  this.#documentModel,
                  this.#layerIds
              )
            : ''
    }

    /**
     * Takes over another choice. Without layers, the files stay the same.
     * @param {{ renderMode?: string, layerId?: string, layerIds?: string[] }} selection Selection details.
     * @returns {boolean} Whether the board view has to show other files.
     */
    apply({ renderMode, layerId, layerIds }) {
        const nextLayerIds =
            layerIds === undefined && layerId === undefined
                ? this.#layerIds
                : PcbGerberRenderSelectionModel.resolveLayerIds(
                      this.#documentModel,
                      layerIds,
                      layerId
                  )
        const nextRenderMode = PcbGerberRenderSelectionModel.resolveRenderMode(
            renderMode,
            nextLayerIds
        )
        const isChanged =
            nextRenderMode !== this.#renderMode ||
            (nextRenderMode === 'separated' &&
                !PcbGerberRenderSelectionModel.sameStringList(
                    nextLayerIds,
                    this.#layerIds
                ))
        this.#layerIds = nextLayerIds
        this.#renderMode = nextRenderMode
        return isChanged
    }
}
