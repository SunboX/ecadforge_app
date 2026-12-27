import { EarlyDrawing } from './ui/EarlyDrawing.mjs'

/**
 * Lets the parser worker draw what one load will show, and shows the drawing
 * while the rest is still being read. An open document stays in view until the
 * new one is complete, which then has its drawing at once.
 */
export class AppControllerEarlyDrawing {
    /** @type {import('./core/AppState.mjs').AppState} */
    #state

    /** @type {{ adoptPreferredView: boolean, chosenView: () => string, preferredView?: string, preferredDocument?: string }} */
    #load

    /** @type {EarlyDrawing | null} */
    #drawing = null

    /** @type {string} */
    #previousView = ''

    /**
     * @param {import('./core/AppState.mjs').AppState} state App state.
     * @param {{ adoptPreferredView: boolean, chosenView: () => string, preferredView?: string, preferredDocument?: string }} load What decides which document the load shows first, as for the finished load. `chosenView` reads the view that the user chose since the load began.
     */
    constructor(state, load) {
        this.#state = state
        this.#load = load
    }

    /**
     * Returns what the parser worker needs to know to draw the right document.
     * @returns {{ activeView: string, drawingSheet?: string, adoptPreferredView: boolean, chosenView: string, preferredView: string, preferredDocument: string }}
     */
    get wish() {
        const load = this.#load
        const { activeView, drawingSheet } = this.#state.getSnapshot()
        return {
            activeView,
            ...(drawingSheet && drawingSheet !== 'auto'
                ? { drawingSheet }
                : {}),
            adoptPreferredView: load.adoptPreferredView,
            chosenView: load.chosenView(),
            preferredView: String(load.preferredView || ''),
            preferredDocument: String(load.preferredDocument || '')
        }
    }

    /**
     * Takes the drawing from the parser worker and shows it, unless the page
     * has something else to show by now.
     * @param {object} data Drawing as the parser worker sends it.
     * @returns {void}
     */
    receive(data) {
        this.#drawing = new EarlyDrawing(data)
        const { view } = this.#drawing
        const snapshot = this.#state.getSnapshot()
        const chosenView = this.#load.chosenView()
        if (
            snapshot.documents.length ||
            snapshot.earlyDrawing ||
            snapshot.parseStatus !== 'loading' ||
            (chosenView && chosenView !== view)
        ) {
            return
        }

        this.#previousView = snapshot.activeView
        this.#state.patch({ earlyDrawing: this.#drawing, activeView: view })
    }

    /**
     * Hands the drawing to its document.
     * @param {object[]} documents Finished documents of the load.
     * @returns {void}
     */
    finish(documents) {
        this.#drawing?.finish(documents)
    }

    /**
     * Takes the drawing away again after the load has failed. The change is
     * announced together with the failure.
     * @returns {void}
     */
    cancel() {
        if (
            !this.#previousView ||
            this.#state.getSnapshot().earlyDrawing !== this.#drawing
        ) {
            return
        }

        this.#state.stage({
            earlyDrawing: null,
            activeView: this.#load.chosenView() || this.#previousView
        })
    }
}
