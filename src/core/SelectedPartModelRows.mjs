/**
 * Tells which 3D models a footprint shows, and where they lie in it.
 */
export class SelectedPartModelRows {
    /**
     * Keeps the 3D models that are in the archive or in the libraries of KiCad,
     * and names the file of each in `model_path`. The export also puts the
     * bodies of a part together into one model. The footprint shows that one
     * only if no row states a model of its own, as it would show every body
     * twice otherwise.
     * @param {object[]} rows Rows laid out as a library stores them.
     * @param {object[]} models Packaged 3D models.
     * @param {import('./SelectedPartLibraryRows.mjs').Placement | null} placement Placement of the footprint on the board.
     * @returns {{ rows: object[], models: object[] }} Rows and models of the footprint.
     */
    static build(rows, models, placement) {
        const packaged = new Set(
            models.map((entry) => SelectedPartModelRows.path(entry))
        )
        const kept = rows
            .map((row) => {
                if (row.type !== 'cad_component') return row
                const paths = SelectedPartModelRows.#rowPaths(row)
                const path =
                    paths.find((candidate) => packaged.has(candidate)) ||
                    paths.find((candidate) => candidate.startsWith('${'))
                return path ? { ...row, model_path: path } : null
            })
            .filter(Boolean)
        const component = rows.find((row) => row.type === 'pcb_component')
        if (!component || kept.some((row) => row.type === 'cad_component')) {
            return {
                rows: kept,
                models: models.filter((entry) => entry.generated !== true)
            }
        }

        const generated = models
            .filter((entry) => entry.generated === true)
            .map((entry, index) => ({
                type: 'cad_component',
                cad_component_id: 'generated_model_' + (index + 1),
                pcb_component_id: component.pcb_component_id,
                source_component_id: component.source_component_id,
                // These fields count as KiCad does.
                model_offset: { x: 0, y: 0, z: 0 },
                model_rotation:
                    SelectedPartModelRows.#generatedRotation(placement),
                model_path: SelectedPartModelRows.path(entry)
            }))
        return { rows: [...kept, ...generated], models }
    }

    /**
     * Returns the rotation that brings a generated model into the footprint.
     * Generated models have their height along `y` and are turned as the part
     * is on the board. KiCad counts the rotation of models clockwise and
     * applies `x` first, then `y`, then `z`.
     * @param {import('./SelectedPartLibraryRows.mjs').Placement} placement Placement of the footprint on the board.
     * @returns {{ x: number, y: number, z: number }}
     */
    static #generatedRotation({ turn, isBottom, conventions }) {
        const full = (angle) => (((angle % 360) + 360) % 360) + 0
        if (!isBottom) return { x: -90, y: 0, z: full(turn) }
        return conventions.flippedAxis === 'x'
            ? { x: -90, y: 180, z: full(-turn) }
            : { x: 90, y: 0, z: full(-turn) }
    }

    /**
     * Returns the path that names a packaged model in the documents.
     * @param {{ path?: string, sourcePath?: string, name?: string }} entry Packaged model.
     * @returns {string}
     */
    static path(entry) {
        return entry.path || entry.sourcePath || entry.name || ''
    }

    /**
     * Collects the paths that a CAD row states.
     * @param {object} row CAD component row.
     * @returns {string[]}
     */
    static #rowPaths(row) {
        return [
            ...Object.entries(row)
                .filter(([field]) => /^model_[a-z0-9]+_url$/u.test(field))
                .map(([, value]) => value),
            row.model_asset?.project_relative_path,
            row.model_asset?.url
        ]
            .map((value) => String(value || '').trim())
            .filter(Boolean)
    }
}
