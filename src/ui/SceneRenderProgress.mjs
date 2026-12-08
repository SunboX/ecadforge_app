/** Estimates completed scene work from submitted geometry and measured renderer batches. */
export class SceneRenderProgress {
    #weights
    #ratios = { board: 0, artwork: 0, copper: 0, models: 0 }
    #counts = new Map()
    #completed = { artwork: 0, copper: 0 }
    #estimate = 0

    /** @param {object} row Renderer event. @returns {number} Nondecreasing overall fraction. */
    update(row) {
        if (row.stage === 'complete') return 1
        if (row.work) this.#weights = row.work
        const part = row.total > 0 ? row.completed / row.total : 0
        if (!this.#weights) {
            if (row.stage === 'bodies')
                this.#estimate = Math.max(this.#estimate, 0.07 * part)
            if (row.stage === 'placements')
                this.#estimate = Math.max(this.#estimate, 0.07 + 0.07 * part)
            return this.#estimate
        }
        const weights = this.#weights
        if (row.stage === 'artwork') this.#ratios.board = 1
        if (row.stage === 'copper') this.#ratios.artwork = 1
        if (row.stage === 'drills') this.#ratios.board = part
        if (row.stage === 'models') {
            this.#ratios.models = part
            if (!row.background) this.#ratios.copper = 1
        }
        if (
            ['silkscreen', 'paste', 'tracks', 'arcs', 'fills', 'pads'].includes(
                row.stage
            )
        ) {
            const group = ['silkscreen', 'paste'].includes(row.stage)
                ? 'artwork'
                : 'copper'
            const prev = this.#counts.get(row.stage) || 0
            this.#completed[group] += Math.max(0, row.completed - prev)
            this.#counts.set(row.stage, row.completed)
            this.#ratios[group] = Math.min(
                1,
                this.#completed[group] / (weights[group] || 1)
            )
        }
        let done = 0,
            total = 0
        for (const [key, weight] of Object.entries(weights)) {
            done += weight * this.#ratios[key]
            total += weight
        }
        this.#estimate = Math.max(
            this.#estimate,
            0.14 + (0.85 * done) / (total || 1)
        )
        return this.#estimate
    }
}
