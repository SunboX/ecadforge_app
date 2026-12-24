/**
 * Joins all steps of a 3D view into one share of the progress bar that never
 * decreases. The view estimates how much of its loading time is over. The
 * steps before it get a fixed part of the bar.
 */
export class SceneRenderProgress {
    /** The bar is only full once the view is. */
    static #LOADING_END = 0.99

    /** A search asks a website for each part, which takes far longer. */
    static #PREPARATION = { modelSearch: 0.3, bodies: 0.03, placements: 0.03 }

    #step = ''
    #start = 0
    #value = 0

    /**
     * Takes over the next progress event.
     * @param {{ stage: string, completed?: number, total?: number, overall?: number }} row Progress event of the preparation or the view.
     * @returns {number} Finished share from 0 to 1.
     */
    update(row) {
        if (row.stage === 'complete') return 1

        const isLoading = row.overall >= 0
        const step = isLoading ? 'loading' : row.stage
        if (step !== this.#step) {
            this.#step = step
            this.#start = this.#value
        }

        const share = isLoading
            ? SceneRenderProgress.#LOADING_END - this.#start
            : SceneRenderProgress.#PREPARATION[step] || 0
        const done = isLoading ? row.overall : row.completed / row.total || 0
        this.#value = Math.max(this.#value, this.#start + share * done)
        return this.#value
    }
}
