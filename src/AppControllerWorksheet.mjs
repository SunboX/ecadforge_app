import { ExternalWorksheet } from './core/ExternalWorksheet.mjs'

/** Applies manual drawing sheets to the initiating project, including after a tab change. */
export class AppControllerWorksheet {
    #pending = new Map()

    /**
     * @param {object} view Viewer event interface.
     * @param {object} state Viewer state.
     */
    bind(view, state) {
        view.bindWorksheetChange?.((choice) => this.#select(state, choice))
    }

    /**
     * Replacing a selection cancels its pending request. A failed replacement retains
     * the previous valid worksheet so the user can keep working.
     * @param {object} state Viewer state.
     * @param {{file?: File, url?: string, reset?: boolean}} choice User action.
     */
    async #select(state, choice) {
        const snapshot = state.getSnapshot()
        const entry = snapshot.documents.find(
            (item) => item.id === snapshot.activeDocumentId
        )
        const key = ExternalWorksheet.scope(entry)
        if (!key || snapshot.activeView !== 'schematic') return
        this.#pending.get(key)?.abort()
        if (choice.reset) {
            this.#pending.delete(key)
            state.setExternalWorksheet(key, null)
            return
        }
        const previous = snapshot.externalWorksheet || {}
        const request = new AbortController()
        this.#pending.set(key, request)
        const timeout = setTimeout(() => request.abort(), 30000)
        state.setExternalWorksheet(key, {
            ...previous,
            error: undefined,
            loading: true
        })
        try {
            const result = await ExternalWorksheet.load(choice, request.signal)
            if (this.#pending.get(key) !== request) return
            state.setExternalWorksheet(
                key,
                result.error
                    ? { ...previous, loading: false, error: result.error }
                    : result
            )
        } finally {
            clearTimeout(timeout)
            if (this.#pending.get(key) === request) this.#pending.delete(key)
        }
    }
}
