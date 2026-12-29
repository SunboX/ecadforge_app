import {
    CircuitJsonKicadModExporter,
    CircuitJsonKicadProjectExporter
} from 'kicad-toolkit/extensions'
import { SelectedPartCircuitJson } from './SelectedPartCircuitJson.mjs'
import { SelectedPartLibraryRows } from './SelectedPartLibraryRows.mjs'
import { SelectedPartModelRows } from './SelectedPartModelRows.mjs'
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
        // KiCad reverses the inner layers of every footprint that it puts on the
        // bottom, so the library holds them the other way round.
        const frame = {
            ...SelectedPartRowConventions.of(model),
            swapsInnerLayers: true
        }
        const placed = SelectedPartModelRows.build(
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
        const drawn = shown.filter((row) => row.type === 'schematic_component')
        // Every drawn symbol states its name. Only a part without any leaves
        // that to the source, whose name would count for all of its symbols.
        const nameRows = new Set(
            drawn.length
                ? drawn
                : shown.filter((row) => row.type === 'source_component')
        )
        const rows = shown.map((row) => {
            // The part names its footprint too: without a board there is no
            // other row, and the exporter would take the reference as it is.
            const named = ['source_component', 'pcb_component'].includes(
                row.type
            )
                ? SelectedPartKicadRowsExporter.#named(row, 'kicad_footprint', {
                      footprintName: partName
                  })
                : row
            if (!nameRows.has(row)) return named
            return SelectedPartKicadRowsExporter.#named(named, 'kicad_symbol', {
                symbolName: SelectedPartCircuitJson.symbolName(
                    part,
                    partName,
                    drawn.length ? row : undefined
                )
            })
        })
        const options = {
            projectName: partName,
            libraryName: partName,
            modelFiles: placed.models.map((entry) => ({
                ...entry,
                // The exporter finds a model by the path that its row states.
                sourcePath: SelectedPartModelRows.path(entry)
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
     * @param {object} row Source, schematic, or board component.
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
}
