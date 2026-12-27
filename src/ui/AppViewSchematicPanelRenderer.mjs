import { PcbComponentSelectionModel } from '../core/PcbComponentSelectionModel.mjs'
import { AppViewSchematicContentReuseModel } from './AppViewSchematicContentReuseModel.mjs'
import { SchematicViewController } from './SchematicViewController.mjs'
import { SchematicViewportPreserver } from './SchematicViewportPreserver.mjs'

/**
 * Mounts the schematic view from an AppView snapshot.
 */
export class AppViewSchematicPanelRenderer {
    /**
     * Brings the mounted schematic view to the state of a snapshot.
     * @param {HTMLElement | null} contentNode Content mount node.
     * @param {SchematicViewController | null} controller Active schematic controller.
     * @param {object} snapshot App state snapshot.
     * @returns {boolean} False when the content has to be mounted anew.
     */
    static show(contentNode, controller, snapshot) {
        if (
            AppViewSchematicContentReuseModel.shouldReuse(contentNode, snapshot)
        ) {
            return true
        }
        if (
            !controller ||
            !AppViewSchematicContentReuseModel.isSameView(
                contentNode,
                snapshot
            ) ||
            !controller.update(
                AppViewSchematicPanelRenderer.#selection(snapshot)
            )
        ) {
            return false
        }

        AppViewSchematicContentReuseModel.remember(contentNode, snapshot)
        return true
    }

    /**
     * Captures a schematic viewport before the panel is replaced.
     * @param {HTMLElement | null} contentNode Content mount node.
     * @param {object} snapshot App state snapshot.
     * @returns {string}
     */
    static captureViewport(contentNode, snapshot) {
        return SchematicViewportPreserver.capture(contentNode, snapshot)
    }

    /**
     * Clears remembered schematic panel state from the content node.
     * @param {HTMLElement | null} contentNode Content mount node.
     * @returns {void}
     */
    static clear(contentNode) {
        SchematicViewportPreserver.clear(contentNode)
        AppViewSchematicContentReuseModel.clear(contentNode)
    }

    /**
     * Mounts the schematic view and remembers what it shows.
     * @param {{ contentNode: HTMLElement, snapshot: object, preservedViewBox: string, mount?: import('./SchematicViewMount.mjs').SchematicViewMount | null, onSheetSelection?: (sheetFile: string) => void, onComponentSelectionChange: (change: { documentId: string, componentKey: string, source?: string }, options?: { isFollowed?: boolean }) => void, onNetSelectionChange: ((change: { documentId: string, netName: string, source?: string }) => void) | null }} options Render options.
     * @returns {SchematicViewController}
     */
    static render(options) {
        const { contentNode, snapshot } = options
        const documentId = String(snapshot?.activeDocumentId || '')
        const controller = new SchematicViewController(
            contentNode,
            snapshot.documentModel,
            {
                ...AppViewSchematicPanelRenderer.#selection(snapshot),
                drawingSheet: snapshot.drawingSheet,
                worksheet: snapshot.externalWorksheet?.worksheet,
                documentId,
                preservedViewBox: options.preservedViewBox,
                mount: options.mount,
                onSheetSelection: options.onSheetSelection,
                onComponentSelectionChange: options.onComponentSelectionChange,
                onNetSelectionChange: options.onNetSelectionChange
            }
        )
        SchematicViewportPreserver.remember(
            contentNode,
            documentId,
            snapshot.documentModel
        )
        AppViewSchematicContentReuseModel.remember(contentNode, snapshot)
        return controller
    }

    /**
     * Resolves the selection that the sheet of a snapshot shows.
     * @param {object} snapshot App state snapshot.
     * @returns {{ selectedComponentKey: string, selectedNetName: string }}
     */
    static #selection(snapshot) {
        const documentId = String(snapshot?.activeDocumentId || '')

        return {
            // Symbols are known by their reference, also beside a board.
            selectedComponentKey: PcbComponentSelectionModel.resolveReference(
                snapshot?.documentModel,
                snapshot?.selectedPcbComponents?.[documentId]
            ),
            selectedNetName: String(snapshot?.selectedNets?.[documentId] || '')
        }
    }
}
