import { SchematicComponentSelectionBinder } from './SchematicComponentSelectionBinder.mjs'
import { SchematicSelectionMarkerBoundsResolver } from './SchematicSelectionMarkerBoundsResolver.mjs'
import { SchematicViewMount } from './SchematicViewMount.mjs'
import { SchematicViewRenderer } from './SchematicViewRenderer.mjs'
import { SchematicViewportController } from './SchematicViewportController.mjs'
import { SchematicViewportPreserver } from './SchematicViewportPreserver.mjs'

/**
 * Owns the view of one sheet in the page: its drawing, its viewport, and the
 * clicks on its symbols and nets.
 */
export class SchematicViewController {
    /** @type {object} */
    #documentModel

    /** @type {string} */
    #drawingSheet
    #worksheet

    /** @type {string} */
    #selectedComponentKey

    /** @type {SchematicViewMount} */
    #mount

    /** @type {SchematicViewportController | null} */
    #viewport

    /** @type {() => void} */
    #disposeSelection

    /**
     * @param {any} contentNode Mount node of the view.
     * @param {object} documentModel Document model.
     * @param {object} options View options.
     * @param {((sheetFile: string) => void) | null} [options.onSheetSelection] Open a linked sheet.
     * @param {string} options.documentId Document id of the emitted selections.
     * @param {object} [options.worksheet] Optional manual KiCad layout.
     * @param {string} [options.drawingSheet] Drawing sheet preference.
     * @param {string} [options.selectedComponentKey] Reference of the selected symbol.
     * @param {string} [options.selectedNetName] Name of the selected net.
     * @param {string} [options.preservedViewBox] View box that the sheet had before.
     * @param {SchematicViewMount | null} [options.mount] Mount that shows the drawing already.
     * @param {((change: { documentId: string, componentKey: string, source?: string }, options?: { isFollowed?: boolean }) => void) | null} [options.onComponentSelectionChange] Symbol selection callback.
     * @param {((change: { documentId: string, netName: string, source?: string }) => void) | null} [options.onNetSelectionChange] Net selection callback.
     */
    constructor(contentNode, documentModel, options) {
        this.#documentModel = documentModel
        this.#drawingSheet = options.drawingSheet || 'auto'
        this.#worksheet = options.worksheet
        this.#selectedComponentKey = String(options.selectedComponentKey || '')
        this.#mount = options.mount || new SchematicViewMount(contentNode)
        const view = this.#prepare(options)
        this.#mount.replace(view)

        const svgNode = contentNode.querySelector('.schematic-svg')
        const defaultViewBox = svgNode?.getAttribute?.('viewBox') || ''
        const isRestored = SchematicViewportPreserver.restore(
            contentNode,
            options.preservedViewBox
        )
        this.#viewport = SchematicViewController.#createViewport(
            svgNode,
            defaultViewBox
        )
        this.#centerSelection(view, isRestored)
        this.#disposeSelection = SchematicComponentSelectionBinder.bind(
            svgNode,
            options.documentId,
            options.onComponentSelectionChange || null,
            options.onNetSelectionChange || null,
            options.onSheetSelection || null
        )
    }

    /**
     * Shows another selection on the mounted sheet.
     * @param {{ selectedComponentKey?: string, selectedNetName?: string }} selection Selected symbol and net.
     * @returns {boolean} False when the view has to be built anew.
     */
    update(selection) {
        const selectedComponentKey = String(
            selection.selectedComponentKey || ''
        )
        const view = this.#prepare(selection)
        if (!this.#mount.update(view)) return false

        if (selectedComponentKey !== this.#selectedComponentKey) {
            this.#selectedComponentKey = selectedComponentKey
            this.#centerSelection(view, true)
        }
        return true
    }

    /**
     * Ends all interaction with the view.
     * @returns {void}
     */
    dispose() {
        this.#viewport?.dispose()
        this.#viewport = null
        this.#disposeSelection()
    }

    /**
     * Renders the sheet for a selection.
     * @param {{ selectedComponentKey?: string, selectedNetName?: string }} selection Selected symbol and net.
     * @returns {import('./SchematicViewMarkup.mjs').SchematicViewMarkup}
     */
    #prepare(selection) {
        return SchematicViewRenderer.prepare(
            this.#documentModel,
            selection.selectedComponentKey,
            selection.selectedNetName,
            this.#drawingSheet,
            this.#worksheet
        )
    }

    /**
     * Brings the selected symbol into view.
     * @param {import('./SchematicViewMarkup.mjs').SchematicViewMarkup} view Rendered view.
     * @param {boolean} keepsViewport Whether a symbol that is visible already leaves the viewport as it is.
     * @returns {void}
     */
    #centerSelection(view, keepsViewport) {
        SchematicSelectionMarkerBoundsResolver.centerViewport(
            this.#viewport,
            view.symbolMarkup,
            this.#selectedComponentKey,
            keepsViewport
        )
    }

    /**
     * Creates a viewport controller when the SVG node has the needed API.
     * @param {any} svgNode Candidate SVG node.
     * @param {string} defaultViewBox View box that shows the whole sheet.
     * @returns {SchematicViewportController | null}
     */
    static #createViewport(svgNode, defaultViewBox) {
        const isUsable = [
            'getAttribute',
            'setAttribute',
            'getBoundingClientRect',
            'addEventListener',
            'removeEventListener'
        ].every((name) => typeof svgNode?.[name] === 'function')

        return isUsable
            ? new SchematicViewportController(svgNode, { defaultViewBox })
            : null
    }
}
