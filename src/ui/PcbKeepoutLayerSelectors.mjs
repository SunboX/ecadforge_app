import { PcbLayerVisibilityModel } from '../core/PcbLayerVisibilityModel.mjs'

const LAYERS_ATTRIBUTE = 'data-keepout-layers'

/**
 * Hides keepouts with their layers. A keepout may lie on several layers, and
 * then stays visible until all of them are hidden.
 */
export class PcbKeepoutLayerSelectors {
    /**
     * Returns the CSS selectors of the keepouts to hide.
     * @param {{ includes: (text: string) => boolean }} drawing Drawing of the board side.
     * @param {object} documentModel Document model.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @returns {string[]}
     */
    static resolve(drawing, documentModel, hiddenLayers) {
        const hidden = new Set((hiddenLayers || []).map(String))
        if (!hidden.size || !drawing.includes(LAYERS_ATTRIBUTE + '=')) {
            return []
        }

        const keys = PcbLayerVisibilityModel.resolveLayers(documentModel).map(
            (layer, index) =>
                PcbLayerVisibilityModel.resolveLayerKey(layer, index)
        )
        const hiddenList = PcbKeepoutLayerSelectors.#attributeList(
            keys.filter((key) => hidden.has(key))
        )
        const visibleList = PcbKeepoutLayerSelectors.#attributeList(
            keys.filter((key) => !hidden.has(key))
        )
        if (!hiddenList) return []

        return [
            '.pcb-keepout:is(' +
                hiddenList +
                ')' +
                (visibleList ? ':not(' + visibleList + ')' : '')
        ]
    }

    /**
     * Returns a selector list that matches keepouts on any of the layers.
     * @param {string[]} keys Layer keys.
     * @returns {string}
     */
    static #attributeList(keys) {
        return keys
            .map(
                (key) =>
                    '[' +
                    LAYERS_ATTRIBUTE +
                    "~='" +
                    key.replaceAll('\\', '\\\\').replaceAll("'", "\\'") +
                    "']"
            )
            .join(', ')
    }
}
