import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import { EcadGerberFabrication } from '../core/ecad/EcadGerberFabrication.mjs'

/** @typedef {{ renderMode: '' | 'composite' | 'separated', layerId: string, layerIds: string[] }} PcbGerberDrawingSelection Options of the Gerber renderer. */

/**
 * Resolves Gerber source-file rendering from PCB viewer state.
 */
export class PcbViewGerberLayerSelection {
    /**
     * Resolves the Gerber renderer options for the active layer state. Chosen
     * files are drawn alone. Otherwise the whole board is drawn, unless only
     * layers are visible that its drawing leaves out, such as solder masks.
     * @param {object} documentModel Document model.
     * @param {{ gerberRenderMode?: string, gerberLayerId?: string, gerberLayerIds?: string[] }} viewerOptions View options.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @param {(layerId: string) => boolean} isDrawnWithBoard Tells whether the drawing of the whole board shows a source layer.
     * @returns {PcbGerberDrawingSelection}
     */
    static resolve(
        documentModel,
        viewerOptions,
        hiddenLayers,
        isDrawnWithBoard
    ) {
        const layers = PcbViewGerberLayerSelection.#gerberLayers(documentModel)
        if (viewerOptions.gerberRenderMode === 'separated' && layers.length) {
            const chosenLayerIds = PcbViewGerberLayerSelection.#validLayerIds(
                layers,
                PcbViewGerberLayerSelection.#requestedLayerIds(viewerOptions)
            )
            return PcbViewGerberLayerSelection.#selection(
                chosenLayerIds.length
                    ? chosenLayerIds
                    : [String(layers[0]?.id || '')],
                'separated'
            )
        }

        const visibleLayerIds = PcbViewGerberLayerSelection.#visibleLayerIds(
            layers,
            hiddenLayers
        )
        return visibleLayerIds?.length &&
            !visibleLayerIds.some(isDrawnWithBoard)
            ? PcbViewGerberLayerSelection.#selection(
                  visibleLayerIds,
                  'separated'
              )
            : PcbViewGerberLayerSelection.wholeBoard(documentModel)
    }

    /**
     * Resolves the Gerber renderer options for the drawing of the whole board.
     * @param {object} documentModel Document model.
     * @returns {PcbGerberDrawingSelection} Options, which are empty for other formats.
     */
    static wholeBoard(documentModel) {
        if (!PcbViewGerberLayerSelection.#isGerberDocument(documentModel)) {
            return { renderMode: '', layerId: '', layerIds: [] }
        }

        const [firstLayer] =
            PcbViewGerberLayerSelection.#gerberLayers(documentModel)
        return PcbViewGerberLayerSelection.#selection(
            [String(firstLayer?.id || '')],
            'composite'
        )
    }

    /**
     * Returns selected source-layer ids from viewer options.
     * @param {{ gerberLayerId?: string, gerberLayerIds?: string[] }} viewerOptions View options.
     * @returns {string[]}
     */
    static #requestedLayerIds(viewerOptions) {
        const requested = Array.isArray(viewerOptions.gerberLayerIds)
            ? viewerOptions.gerberLayerIds.map(String).filter(Boolean)
            : []
        const requestedLayerId = String(viewerOptions.gerberLayerId || '')
        if (!requested.length && requestedLayerId) {
            requested.push(requestedLayerId)
        }
        return requested
    }

    /**
     * Returns requested ids that exist in the Gerber source layer list.
     * @param {object[]} layers Gerber source layers.
     * @param {string[]} requestedLayerIds Requested ids.
     * @returns {string[]}
     */
    static #validLayerIds(layers, requestedLayerIds) {
        const availableIds = new Set(
            layers.map((layer) => String(layer?.id || '')).filter(Boolean)
        )
        return requestedLayerIds.filter((layerId) => availableIds.has(layerId))
    }

    /**
     * Resolves source-layer ids left visible by generic layer visibility state.
     * @param {object[]} layers Gerber source layers.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @returns {string[] | null}
     */
    static #visibleLayerIds(layers, hiddenLayers) {
        if (!Array.isArray(hiddenLayers) || !hiddenLayers.length) return null

        const hidden = new Set(hiddenLayers.map(String))
        let matchedHiddenLayer = false
        const visible = layers.filter((layer) => {
            const hiddenLayer = PcbViewGerberLayerSelection.#layerAliases(
                layer
            ).some((alias) => hidden.has(alias))
            if (hiddenLayer) matchedHiddenLayer = true
            return !hiddenLayer
        })

        if (!matchedHiddenLayer) return null
        return visible.map((layer) => String(layer?.id || '')).filter(Boolean)
    }

    /**
     * Builds stable aliases for one Gerber source layer.
     * @param {object} layer Source layer.
     * @returns {string[]}
     */
    static #layerAliases(layer) {
        const values = [
            layer?.key,
            layer?.id,
            layer?.name,
            layer?.fileName,
            layer?.role
        ].filter((value) => value !== undefined && value !== null)
        return [
            ...new Set(
                values
                    .flatMap((value) => [
                        String(value),
                        PcbViewGerberLayerSelection.#baseName(value)
                    ])
                    .filter(Boolean)
            )
        ]
    }

    /**
     * Creates a renderer selection object from ordered layer ids.
     * @param {string[]} layerIds Ordered source-layer ids.
     * @param {'composite' | 'separated'} requestedMode Requested render mode.
     * @returns {PcbGerberDrawingSelection}
     */
    static #selection(layerIds, requestedMode) {
        const ids = layerIds.map(String).filter(Boolean)
        return {
            renderMode:
                requestedMode === 'separated' && ids.length
                    ? 'separated'
                    : 'composite',
            layerId: ids[0] || '',
            layerIds: ids
        }
    }

    /**
     * Resolves Gerber source layers.
     * @param {object} documentModel Document model.
     * @returns {object[]}
     */
    static #gerberLayers(documentModel) {
        return EcadGerberFabrication.layers(documentModel)
    }

    /**
     * Returns true when a document is a Gerber fabrication document.
     * @param {object} documentModel Document model.
     * @returns {boolean}
     */
    static #isGerberDocument(documentModel) {
        return (
            EcadFormatRegistry.sourceFormatForDocument(documentModel) ===
            'gerber'
        )
    }

    /**
     * Resolves a basename alias from a path-like layer identifier.
     * @param {unknown} value Path-like value.
     * @returns {string}
     */
    static #baseName(value) {
        const text = String(value || '').replace(/\\+/gu, '/')
        return text.split('/').filter(Boolean).pop() || text
    }
}
