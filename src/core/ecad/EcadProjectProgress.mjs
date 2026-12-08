/** Aggregates independently loading format groups and differently sized project documents. */
export class EcadProjectProgress {
    static #phases = [
        'decode',
        'streams',
        'records',
        'index',
        'adapt',
        'project',
        'elements',
        'validate'
    ]
    #groups
    #total

    /** @param {object[][]} entryGroups Named parser entries for each format. */
    constructor(entryGroups) {
        this.#groups = entryGroups.map((entries) => {
            const sizes = new Map(
                entries.map((entry) => [
                    entry.name,
                    Math.max(1, entry.buffer?.byteLength || 0)
                ])
            )
            const weight = [...sizes.values()].reduce(
                (sum, size) => sum + size,
                0
            )
            return { sizes, weight, credited: new Set(), bytes: 0, fraction: 0 }
        })
        this.#total = this.#groups.reduce((sum, group) => sum + group.weight, 0)
    }

    /** @param {number} index Format group index. @param {object} row Toolkit project progress. @returns {number} Combined fraction. */
    update(index, row) {
        const g = this.#groups[index]
        const part = row.document
        const phase = EcadProjectProgress.#phases.indexOf(part?.phase)
        const within =
            phase < 0
                ? 0
                : (phase + (part.total > 0 ? part.completed / part.total : 0)) /
                  EcadProjectProgress.#phases.length
        let ratio = row.total > 0 ? (row.completed + within) / row.total : 0
        if (g.sizes.size === row.total && g.sizes.has(row.detail)) {
            const bytes = g.sizes.get(row.detail)
            if (!part && !g.credited.has(row.detail)) {
                g.credited.add(row.detail)
                g.bytes += bytes
            }
            ratio = (g.bytes + within * bytes) / g.weight
        }
        g.fraction = Math.max(g.fraction, Math.min(1, ratio))
        return this.#fraction()
    }

    /** @param {number} index Finished group index. @returns {number} Combined fraction. */
    finish(index) {
        this.#groups[index].fraction = 1
        return this.#fraction()
    }

    /** @returns {number} Size-weighted completion across all format groups. */
    #fraction() {
        return (
            this.#groups.reduce((sum, g) => sum + g.fraction * g.weight, 0) /
            (this.#total || 1)
        )
    }
}
