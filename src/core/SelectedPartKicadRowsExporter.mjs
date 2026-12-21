import {
    CircuitJsonKicadModExporter,
    CircuitJsonKicadProjectExporter
} from 'kicad-toolkit/extensions'
import { SelectedPartCircuitJson } from './SelectedPartCircuitJson.mjs'
import { SelectedPartLibraryRows } from './SelectedPartLibraryRows.mjs'
import { SelectedPartRowConventions } from './SelectedPartRowConventions.mjs'

/**
 * Writes the KiCad files of a part that CircuitJSON documents show: the symbol
 * and the footprint on their own, and a project that uses both.
 */
export class SelectedPartKicadRowsExporter {
    /**
     * Builds the KiCad entries of a part.
     * @param {{ board: { elements: object[] } | null, drawings: { elements: object[] }[] }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @param {object[]} models Packaged 3D models.
     * @param {string} partName Export artifact name.
     * @returns {{ entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[] }}
     */
    static export(part, model, models, partName) {
        const board = part.board?.elements || []
        // The exporter reads boards as the software of the document writes them.
        const frame = SelectedPartRowConventions.of(model)
        const placed = SelectedPartKicadRowsExporter.#withModels(
            SelectedPartLibraryRows.build(model, board, frame),
            models,
            SelectedPartLibraryRows.placement(model, board)
        )
        // A drawn symbol without pins, such as that of a mounting hole, stays
        // as it is, although its footprint has pads.
        const hasPins =
            !SelectedPartCircuitJson.hasSymbol(model) ||
            model.some((row) => row.type === 'schematic_port')
        const shown = placed.rows.filter(
            (row) => hasPins || row.type !== 'source_port'
        )
        const rows = shown.map((row) => {
            if (row.type === 'source_component') {
                return SelectedPartKicadRowsExporter.#named(
                    row,
                    'kicad_symbol',
                    {
                        symbolName: SelectedPartCircuitJson.symbolName(
                            part,
                            partName
                        )
                    }
                )
            }
            if (row.type !== 'pcb_component') return row
            return SelectedPartKicadRowsExporter.#named(
                row,
                'kicad_footprint',
                { footprintName: partName }
            )
        })
        const options = {
            projectName: partName,
            libraryName: partName,
            modelFiles: placed.models.map((entry) => ({
                ...entry,
                // The exporter finds a model by the path that its row states.
                sourcePath: SelectedPartKicadRowsExporter.#modelPath(entry)
            })),
            schematicScaleFactor: SelectedPartRowConventions.of(
                part.drawings[0]?.elements || []
            ).sheetUnit,
            schematicCenterOnPage: true
        }
        const project = CircuitJsonKicadProjectExporter.export(rows, {
            ...options,
            basePath: 'kicad/project'
        })
        const footprint = CircuitJsonKicadModExporter.export(rows, {
            ...options,
            basePath: 'kicad',
            fileName: partName + '.kicad_mod',
            modelPathPrefix: '../models'
        })
        const symbols = project.entries
            .filter((entry) => entry.path.endsWith('.kicad_sym'))
            .map((entry) => ({
                ...entry,
                path: 'kicad/' + partName + '.kicad_sym'
            }))
        return {
            entries: [
                ...symbols,
                ...[footprint.entry].filter(Boolean),
                ...project.entries
            ],
            diagnostics: project.diagnostics
        }
    }

    /**
     * Names the library entry that the exporter makes of a row.
     * @param {object} row Source or board component.
     * @param {'kicad_symbol' | 'kicad_footprint'} kind Kind of the entry.
     * @param {{ symbolName?: string, footprintName?: string }} name Name of the entry.
     * @returns {object}
     */
    static #named(row, kind, name) {
        return {
            ...row,
            metadata: {
                ...row.metadata,
                [kind]: { ...row.metadata?.[kind], ...name }
            }
        }
    }

    /**
     * Keeps the 3D models that are in the archive or in the libraries of KiCad.
     * The export also puts the bodies of a part together into one model. The
     * footprint shows that one only if no row states a model of its own, as it
     * would show every body twice otherwise.
     * @param {object[]} rows Rows laid out as a library stores them.
     * @param {object[]} models Packaged 3D models.
     * @param {import('./SelectedPartLibraryRows.mjs').Placement | null} placement Placement of the footprint on the board.
     * @returns {{ rows: object[], models: object[] }} Rows and models of the footprint.
     */
    static #withModels(rows, models, placement) {
        const packaged = new Set(
            models.map((entry) =>
                SelectedPartKicadRowsExporter.#modelPath(entry)
            )
        )
        const kept = rows
            .map((row) => {
                if (row.type !== 'cad_component') return row
                const paths = SelectedPartKicadRowsExporter.#rowPaths(row)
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
                    SelectedPartKicadRowsExporter.#generatedRotation(placement),
                model_path: SelectedPartKicadRowsExporter.#modelPath(entry)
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
    static #modelPath(entry) {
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
