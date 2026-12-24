import { EcadGerberFabrication } from '../core/ecad/EcadGerberFabrication.mjs'

/**
 * Stores Gerber render selections owned by AppView sidebar chrome.
 */
export class AppViewGerberRenderSelectionStore {
    /** @type {Map<string, { renderMode: string, layerId: string, layerIds: string[] }>} */
    #selections

    constructor() {
        this.#selections = new Map()
    }

    /**
     * Applies a sidebar row click to one document selection. A file takes the
     * place of those chosen before, unless the click keeps them.
     * @param {{ documentId?: string, renderMode?: string, layerId?: string, keepsOthers?: boolean }} change Sidebar change.
     * @param {object | null} snapshot Current app snapshot.
     * @returns {{ documentId: string, selection: { renderMode: string, layerId: string, layerIds: string[] } } | null}
     */
    apply(change, snapshot) {
        const documentId = String(change?.documentId || '')
        if (!documentId) {
            return null
        }

        const layers = AppViewGerberRenderSelectionStore.#layersForDocument(
            snapshot,
            documentId
        )
        const layerId = String(change?.layerId || '')
        const selection =
            change?.renderMode === 'separated'
                ? this.#chooseLayer(
                      documentId,
                      layerId,
                      layers,
                      change.keepsOthers === true
                  )
                : AppViewGerberRenderSelectionStore.#compositeSelection()

        this.#selections.set(documentId, selection)
        return { documentId, selection }
    }

    /**
     * Tells whether a document shows single files instead of its whole board.
     * @param {string} documentId Document id.
     * @returns {boolean}
     */
    hasChosenFiles(documentId) {
        return this.#chosenLayerIds(documentId).length > 0
    }

    /**
     * Adds stored Gerber selections to a snapshot.
     * @param {object} snapshot App state snapshot.
     * @returns {object}
     */
    withSelections(snapshot) {
        return {
            ...snapshot,
            gerberRenderSelections: this.snapshotValue()
        }
    }

    /**
     * Serializes current selections for renderers.
     * @returns {{ [documentId: string]: { renderMode: string, layerId: string, layerIds: string[] } }}
     */
    snapshotValue() {
        const selections = {}
        for (const [documentId, selection] of this.#selections) {
            selections[documentId] = {
                renderMode: selection.renderMode,
                layerId: selection.layerId,
                layerIds: [...selection.layerIds]
            }
        }
        return selections
    }

    /**
     * Returns the source layers that are chosen in one document.
     * @param {string} documentId Document id.
     * @returns {string[]} Layer ids, none for the whole board.
     */
    #chosenLayerIds(documentId) {
        const selection = this.#selections.get(documentId)
        return selection?.renderMode === 'separated' ? selection.layerIds : []
    }

    /**
     * Chooses one source-layer row. A second click on the only chosen one
     * leads back to the whole board.
     * @param {string} documentId Document id.
     * @param {string} layerId Source layer id.
     * @param {object[]} layers Available layers.
     * @param {boolean} keepsOthers Whether the row only joins or leaves the chosen ones.
     * @returns {{ renderMode: string, layerId: string, layerIds: string[] }}
     */
    #chooseLayer(documentId, layerId, layers, keepsOthers) {
        const chosenIds = this.#chosenLayerIds(documentId)
        const nextIds = new Set(keepsOthers ? chosenIds : [])
        if (
            chosenIds.includes(layerId) &&
            (keepsOthers || chosenIds.length === 1)
        ) {
            nextIds.delete(layerId)
        } else {
            nextIds.add(layerId)
        }

        const layerIds = AppViewGerberRenderSelectionStore.#orderedLayerIds(
            layers,
            nextIds
        )
        if (!layerIds.length) {
            return AppViewGerberRenderSelectionStore.#compositeSelection()
        }

        return {
            renderMode: 'separated',
            layerId: layerIds[0],
            layerIds
        }
    }

    /**
     * Returns the full-stack selection.
     * @returns {{ renderMode: string, layerId: string, layerIds: string[] }}
     */
    static #compositeSelection() {
        return { renderMode: 'composite', layerId: '', layerIds: [] }
    }

    /**
     * Resolves available Gerber source layers for one document.
     * @param {object | null} snapshot Current app snapshot.
     * @param {string} documentId Document id.
     * @returns {object[]}
     */
    static #layersForDocument(snapshot, documentId) {
        const documents = Array.isArray(snapshot?.documents)
            ? snapshot.documents
            : []
        const entry = documents.find(
            (candidate) => String(candidate?.id || '') === documentId
        )
        const documentModel =
            entry?.documentModel ||
            (String(snapshot?.activeDocumentId || '') === documentId
                ? snapshot?.documentModel
                : null)
        return EcadGerberFabrication.layers(documentModel)
    }

    /**
     * Orders selected ids by source layer order and drops unknown ids.
     * @param {object[]} layers Available layers.
     * @param {Set<string>} selectedIds Selected layer ids.
     * @returns {string[]}
     */
    static #orderedLayerIds(layers, selectedIds) {
        return layers
            .map((layer) => String(layer?.id || ''))
            .filter((id) => id && selectedIds.has(id))
    }
}
