import { PcbViewController } from './PcbViewController.mjs'
import { AppViewPcbContentReuseModel } from './AppViewPcbContentReuseModel.mjs'
import { AppViewDownloadHelper } from './AppViewDownloadHelper.mjs'

/**
 * Mounts the 2D PCB controller from an AppView snapshot.
 */
export class AppViewPcbControllerBinder {
    /**
     * Brings the mounted PCB view to the state of a snapshot.
     * @param {HTMLElement | null} contentNode PCB content mount.
     * @param {PcbViewController | null} controller Active PCB controller.
     * @param {object} snapshot App state snapshot.
     * @returns {boolean} False when the content has to be mounted anew.
     */
    static show(contentNode, controller, snapshot) {
        if (
            AppViewPcbContentReuseModel.shouldReuse(
                contentNode,
                controller,
                snapshot
            )
        ) {
            return true
        }
        if (
            typeof controller?.update !== 'function' ||
            !AppViewPcbContentReuseModel.isSameView(
                contentNode,
                controller,
                snapshot
            )
        ) {
            return false
        }

        controller.update(AppViewPcbControllerBinder.#viewState(snapshot))
        AppViewPcbContentReuseModel.remember(contentNode, controller, snapshot)
        return true
    }

    /**
     * Creates a PCB controller and remembers its content signature.
     * @param {object} options Mount options.
     * @param {HTMLElement} options.contentNode PCB content mount.
     * @param {object} options.snapshot App state snapshot.
     * @param {'top' | 'bottom'} options.side Requested PCB side.
     * @param {boolean} [options.keepsSide] Whether the side stays, even if a chosen Gerber file belongs to the other one.
     * @param {string} [options.shownComponentKey] Component that the view has shown as selected before, when the side stays.
     * @param {import('./PcbViewMount.mjs').PcbViewMount | null} [options.mount] Mount that shows the drawing already.
     * @param {((change: { documentId: string, componentKey: string, source?: string }) => void) | null} options.onComponentSelectionChange Component selection callback.
     * @param {((change: { documentId: string, netName: string, source?: string }) => void) | null} options.onNetSelectionChange Net selection callback.
     * @param {((change: { documentId: string, point: object, candidates: object[], selectedCandidate: object | null, source?: string }) => void) | null} options.onInteractionCandidatesChange Candidate preview callback.
     * @param {((message: string, status?: string) => void) | null} options.showStatus Shows a message over the document.
     * @param {((key: string) => string) | null} options.translate Translation lookup.
     * @returns {PcbViewController}
     */
    static attach({
        contentNode,
        snapshot,
        side,
        keepsSide = false,
        shownComponentKey = '',
        mount = null,
        onComponentSelectionChange,
        onNetSelectionChange,
        onInteractionCandidatesChange,
        showStatus = null,
        translate
    }) {
        const controller = new PcbViewController(
            contentNode,
            snapshot.documentModel,
            {
                ...AppViewPcbControllerBinder.#viewState(snapshot),
                documentId: String(snapshot?.activeDocumentId || ''),
                side,
                keepsSide,
                shownComponentKey,
                mount,
                onComponentSelectionChange,
                onNetSelectionChange,
                onInteractionCandidatesChange,
                downloadBytes: (fileName, bytes, contentType) =>
                    AppViewDownloadHelper.downloadBytes(
                        contentNode.ownerDocument,
                        fileName,
                        bytes,
                        contentType
                    ),
                showStatus,
                translate
            }
        )
        AppViewPcbContentReuseModel.remember(contentNode, controller, snapshot)
        return controller
    }

    /**
     * Resolves the state that the PCB view of a snapshot shows.
     * @param {object} snapshot Viewer snapshot.
     * @returns {{ hiddenLayers: string[], hiddenObjects: string[], objectOpacities: { [objectKey: string]: number }, selectedComponentKey: string, selectedNetName: string, gerberRenderMode: string, gerberLayerId: string, gerberLayerIds: string[] }}
     */
    static #viewState(snapshot) {
        const documentId = String(snapshot?.activeDocumentId || '')
        const objectOpacities = snapshot?.pcbObjectOpacities?.[documentId]
        const gerberSelection =
            AppViewPcbControllerBinder.#resolveGerberRenderSelection(
                snapshot,
                documentId
            )
        return {
            hiddenLayers:
                AppViewPcbControllerBinder.#resolveHiddenPcbLayers(snapshot),
            hiddenObjects:
                AppViewPcbControllerBinder.#resolveHiddenPcbObjects(snapshot),
            objectOpacities:
                objectOpacities &&
                typeof objectOpacities === 'object' &&
                !Array.isArray(objectOpacities)
                    ? { ...objectOpacities }
                    : {},
            selectedComponentKey: String(
                snapshot?.selectedPcbComponents?.[documentId] || ''
            ),
            selectedNetName: String(snapshot?.selectedNets?.[documentId] || ''),
            gerberRenderMode: gerberSelection.renderMode,
            gerberLayerId: gerberSelection.layerId,
            gerberLayerIds: gerberSelection.layerIds
        }
    }

    /**
     * Resolves hidden PCB layer keys for the active document.
     * @param {object} snapshot Viewer snapshot.
     * @returns {string[]}
     */
    static #resolveHiddenPcbLayers(snapshot) {
        const documentId = String(snapshot?.activeDocumentId || '')
        const hiddenLayers = snapshot?.hiddenPcbLayers?.[documentId]
        return Array.isArray(hiddenLayers) ? hiddenLayers : []
    }

    /**
     * Resolves hidden PCB object keys for the active document.
     * @param {object} snapshot Viewer snapshot.
     * @returns {string[]}
     */
    static #resolveHiddenPcbObjects(snapshot) {
        const documentId = String(snapshot?.activeDocumentId || '')
        const hiddenObjects = snapshot?.hiddenPcbObjects?.[documentId]
        return Array.isArray(hiddenObjects) ? hiddenObjects : []
    }

    /**
     * Resolves the active Gerber render selection for a document.
     * @param {object} snapshot Viewer snapshot.
     * @param {string} documentId Active document id.
     * @returns {{ renderMode: string, layerId: string, layerIds: string[] }}
     */
    static #resolveGerberRenderSelection(snapshot, documentId) {
        const selection = snapshot?.gerberRenderSelections?.[documentId]
        if (!selection || typeof selection !== 'object') {
            return { renderMode: '', layerId: '', layerIds: [] }
        }
        const layerIds = Array.isArray(selection.layerIds)
            ? selection.layerIds.map(String).filter(Boolean)
            : []
        const layerId = String(selection.layerId || layerIds[0] || '')

        return {
            renderMode:
                selection.renderMode === 'separated'
                    ? 'separated'
                    : 'composite',
            layerId,
            layerIds
        }
    }
}
