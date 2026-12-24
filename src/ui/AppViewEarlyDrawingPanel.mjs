import { PcbViewportPreservation } from './PcbViewportPreservation.mjs'
import { SchematicViewportController } from './SchematicViewportController.mjs'
import { SchematicViewportPreserver } from './SchematicViewportPreserver.mjs'
import { SvgClientBoundsGuard } from './SvgClientBoundsGuard.mjs'

/**
 * Shows the first drawing of a load in the page while its document is still
 * being read. It can be moved and zoomed already. The view of the finished
 * document then keeps the drawing in the page as it is.
 */
export class AppViewEarlyDrawingPanel {
    /** @type {import('./EarlyDrawing.mjs').EarlyDrawing | null} */
    #drawing = null

    /** @type {import('./PcbViewMount.mjs').PcbViewMount | import('./SchematicViewMount.mjs').SchematicViewMount | null} */
    #mount = null

    /** @type {SchematicViewportController | null} */
    #viewport = null

    /**
     * Shows the drawing of a snapshot.
     * @param {HTMLElement} contentNode Content mount node.
     * @param {{ activeView: string, documentModel: object | null, earlyDrawing?: import('./EarlyDrawing.mjs').EarlyDrawing | null }} snapshot App state snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {boolean} False when the active view has no such drawing.
     */
    show(contentNode, snapshot, translate) {
        const drawing = snapshot.documentModel ? null : snapshot.earlyDrawing
        if (!drawing || drawing.view !== snapshot.activeView) {
            this.#clear()
            return false
        }

        const view = drawing.render(translate)
        if (this.#drawing !== drawing || !this.#mount.update(view)) {
            this.#clear()
            this.#drawing = drawing
            this.#mount = drawing.createMount(contentNode)
            this.#mount.replace(view)
            this.#viewport = AppViewEarlyDrawingPanel.#createViewport(
                contentNode.querySelector('.schematic-svg, .pcb-svg')
            )
        }
        AppViewEarlyDrawingPanel.#lockControls(contentNode, true)
        return true
    }

    /**
     * Hands the drawing in the page over to the view of its document.
     * @param {HTMLElement} contentNode Content mount node.
     * @param {{ activeView: string, activeDocumentId?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, documentModel: object | null }} snapshot App state snapshot.
     * @returns {import('./PcbViewMount.mjs').PcbViewMount | import('./SchematicViewMount.mjs').SchematicViewMount | null} Mount of the drawing, or `null` when the page shows no drawing of this document and view.
     */
    release(contentNode, snapshot) {
        const { documentModel, activeView } = snapshot
        const drawing = this.#drawing
        const mount = this.#mount
        if (!documentModel || !drawing) return null

        this.#clear()
        if (
            drawing.documentModel !== documentModel ||
            drawing.view !== activeView
        ) {
            return null
        }

        AppViewEarlyDrawingPanel.#lockControls(contentNode, false)
        AppViewEarlyDrawingPanel.#keepViewport(contentNode, snapshot)
        return mount
    }

    /**
     * Ends all interaction with the drawing.
     * @returns {void}
     */
    #clear() {
        this.#viewport?.dispose()
        this.#viewport = null
        this.#mount = null
        this.#drawing = null
    }

    /**
     * Remembers the present view box as the one of the finished document.
     * @param {HTMLElement} contentNode Content mount node.
     * @param {{ activeView: string, activeDocumentId?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, documentModel: object | null }} snapshot App state snapshot.
     * @returns {void}
     */
    static #keepViewport(contentNode, snapshot) {
        const { documentModel, activeView } = snapshot
        const documentId = String(snapshot.activeDocumentId || '')
        if (activeView === 'schematic') {
            SchematicViewportPreserver.remember(
                contentNode,
                documentId,
                documentModel
            )
            return
        }

        PcbViewportPreservation.capture(contentNode, {
            documentModel,
            side: 'top',
            selectedComponentKey: '',
            boundsKey: PcbViewportPreservation.boundsKey(
                documentModel,
                snapshot.hiddenPcbLayers?.[documentId] || []
            )
        })
    }

    /**
     * Creates the controller for moving and zooming the drawing.
     * @param {any} svgNode Mounted drawing.
     * @returns {SchematicViewportController | null}
     */
    static #createViewport(svgNode) {
        return SvgClientBoundsGuard.isInteractiveSvg(svgNode)
            ? new SchematicViewportController(svgNode)
            : null
    }

    /**
     * Locks the controls above a board as long as they have no document to work
     * on. The progress indicator between them stays readable.
     * @param {HTMLElement} contentNode Content mount node.
     * @param {boolean} isLocked Whether the controls are locked.
     * @returns {void}
     */
    static #lockControls(contentNode, isLocked) {
        for (const control of contentNode.querySelectorAll(
            '.pcb-view__toolbar > :not(.load-activity)'
        )) {
            control.inert = isLocked
        }
    }
}
