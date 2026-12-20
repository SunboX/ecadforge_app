import { EcadGerberFabrication } from '../core/ecad/EcadGerberFabrication.mjs'
import { UiText } from './UiText.mjs'

/**
 * Renders Gerber-specific file controls inside the project sidebar.
 */
export class ViewerSidebarGerberRenderer {
    /**
     * Renders Gerber composite and source-file rows under the active package.
     * @param {{ id: string, documentModel: any }} entry Document entry.
     * @param {string | undefined} activeDocumentId Active document id.
     * @param {{ activeView?: string, gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string, layerIds?: string[] } } }} snapshot Viewer snapshot.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static renderFileRows(entry, activeDocumentId, snapshot, translate = null) {
        const t = UiText.createTranslator(translate)
        const documentId = String(entry?.id || '')
        const documentModel = entry?.documentModel || {}
        if (
            documentId !== String(activeDocumentId || '') ||
            String(snapshot?.activeView || '') !== 'pcb' ||
            !ViewerSidebarGerberRenderer.#isGerberDocument(documentModel)
        ) {
            return ''
        }

        const layers = ViewerSidebarGerberRenderer.#gerberLayers(documentModel)
        if (!layers.length) {
            return ''
        }

        const selection = ViewerSidebarGerberRenderer.#resolveSelection(
            snapshot,
            documentId,
            layers
        )

        return (
            '<div class="viewer-sidebar__gerber-files" role="group" aria-label="' +
            ViewerSidebarGerberRenderer.#escapeHtml(t('sidebar.gerberFiles')) +
            '">' +
            ViewerSidebarGerberRenderer.#renderCompositeRow(
                documentId,
                selection.renderMode !== 'separated',
                t
            ) +
            layers
                .map((layer) =>
                    ViewerSidebarGerberRenderer.#renderLayerRow(
                        documentId,
                        layer,
                        selection,
                        t
                    )
                )
                .join('') +
            '</div>'
        )
    }

    /**
     * Renders the composite Gerber stack row.
     * @param {string} documentId Document id.
     * @param {boolean} selected Whether composite rendering is active.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderCompositeRow(documentId, selected, translate) {
        return (
            '<button class="viewer-sidebar__row viewer-sidebar__row--button viewer-sidebar__row--gerber-file' +
            (selected ? ' is-active' : '') +
            '" type="button" data-gerber-document-id="' +
            ViewerSidebarGerberRenderer.#escapeHtml(documentId) +
            '" data-gerber-render-mode="composite" aria-pressed="' +
            (selected ? 'true' : 'false') +
            '"><strong>' +
            ViewerSidebarGerberRenderer.#escapeHtml(
                translate('sidebar.gerberComposite')
            ) +
            '</strong><span>' +
            ViewerSidebarGerberRenderer.#escapeHtml(
                translate('sidebar.gerberStack')
            ) +
            '</span></button>'
        )
    }

    /**
     * Renders one Gerber source-file row.
     * @param {string} documentId Document id.
     * @param {object} layer Source layer.
     * @param {{ renderMode: string, layerId: string, layerIds: string[] }} selection Active selection.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderLayerRow(documentId, layer, selection, translate) {
        const layerId = String(layer?.id || '')
        const selected =
            selection.renderMode === 'separated' &&
            layerId &&
            selection.layerIds.includes(layerId)
        const label = String(layer?.fileName || layer?.name || layerId)

        return (
            '<button class="viewer-sidebar__row viewer-sidebar__row--button viewer-sidebar__row--gerber-file' +
            (selected ? ' is-active' : '') +
            '" type="button" data-gerber-document-id="' +
            ViewerSidebarGerberRenderer.#escapeHtml(documentId) +
            '" data-gerber-render-mode="separated" data-gerber-layer-id="' +
            ViewerSidebarGerberRenderer.#escapeHtml(layerId) +
            '" aria-pressed="' +
            (selected ? 'true' : 'false') +
            '"><strong>' +
            ViewerSidebarGerberRenderer.#escapeHtml(label) +
            '</strong><span>' +
            ViewerSidebarGerberRenderer.#escapeHtml(
                ViewerSidebarGerberRenderer.#formatLayerDetail(layer, translate)
            ) +
            '</span></button>'
        )
    }

    /**
     * Resolves the currently selected Gerber render row.
     * @param {{ gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string, layerIds?: string[] } } }} snapshot Viewer snapshot.
     * @param {string} documentId Document id.
     * @param {object[]} layers Source layers.
     * @returns {{ renderMode: string, layerId: string, layerIds: string[] }}
     */
    static #resolveSelection(snapshot, documentId, layers) {
        const rawSelection = snapshot?.gerberRenderSelections?.[documentId]
        const requestedLayerIds = Array.isArray(rawSelection?.layerIds)
            ? rawSelection.layerIds.map(String).filter(Boolean)
            : []
        const requestedLayerId = String(rawSelection?.layerId || '')
        if (!requestedLayerIds.length && requestedLayerId) {
            requestedLayerIds.push(requestedLayerId)
        }
        const availableIds = new Set(
            layers.map((layer) => String(layer?.id || '')).filter(Boolean)
        )
        const layerIds = requestedLayerIds.filter((id) => availableIds.has(id))
        const layerId = layerIds[0] || String(layers[0]?.id || '')
        const renderMode =
            rawSelection?.renderMode === 'separated' && layerIds.length
                ? 'separated'
                : 'composite'

        return { renderMode, layerId, layerIds }
    }

    /**
     * Resolves selectable Gerber source layers.
     * @param {object} documentModel Document model.
     * @returns {object[]}
     */
    static #gerberLayers(documentModel) {
        return EcadGerberFabrication.layers(documentModel).filter((layer) =>
            Boolean(String(layer?.id || ''))
        )
    }

    /**
     * Returns true when the document has Gerber source layers.
     * @param {object} documentModel Document model.
     * @returns {boolean}
     */
    static #isGerberDocument(documentModel) {
        return EcadGerberFabrication.layers(documentModel).length > 0
    }

    /**
     * Formats one Gerber source layer detail label. The role is the layer
     * identifier from the Gerber toolkit and stays as it is.
     * @param {object} layer Source layer.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #formatLayerDetail(layer, translate) {
        const role = String(layer?.role || '')
            .replace(/-/g, ' ')
            .trim()
        return role || translate('sidebar.gerberFile')
    }

    /**
     * Escapes user-facing markup.
     * @param {string} value Raw string.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
