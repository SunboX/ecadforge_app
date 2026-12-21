import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Formats of 3D models that a CAD row can name. */
const MODEL_FORMATS = ['step', 'wrl', 'glb', 'gltf', 'stl', 'obj', '3mf']

/**
 * Sums up a part of CircuitJSON documents: its names, its pins and pads, and
 * the 3D models it asks for. The exporters work on the rows themselves.
 */
export class SelectedPartCanonicalResolver {
    /**
     * Resolves a part from its rows.
     * @param {{ source: object | null, board: { elements: object[], source: object | null, component: object } | null, drawings: { elements: object[], component: object }[] }} rows Rows found in the open documents.
     * @param {string} designator Selected component key.
     * @returns {{ designator: string, symbol: object, footprint: object, diagnostics: object[], rows: object }}
     */
    static resolve(rows, designator) {
        const diagnostics = []
        if (!designator) {
            diagnostics.push(
                SelectedPartCanonicalResolver.#error(
                    'selected_part_missing_selection',
                    'No selected component is available for export.'
                )
            )
        }
        if (!rows.source && !rows.drawings.length) {
            diagnostics.push(
                SelectedPartCanonicalResolver.#error(
                    'selected_part_missing_symbol',
                    'No schematic symbol data was found for the selected component.'
                )
            )
        }
        if (!rows.board) {
            diagnostics.push(
                SelectedPartCanonicalResolver.#error(
                    'selected_part_missing_footprint',
                    'No PCB footprint data was found for the selected component.'
                )
            )
        }
        return {
            designator,
            symbol: SelectedPartCanonicalResolver.#symbol(rows, designator),
            footprint: SelectedPartCanonicalResolver.#footprint(
                rows,
                designator
            ),
            diagnostics,
            rows
        }
    }

    /**
     * Names the symbol and its pins. The sheet knows more than the board.
     * @param {{ source: object | null, board: object | null, drawings: object[] }} rows Rows found in the open documents.
     * @param {string} designator Selected component key.
     * @returns {{ name: string, value: string, pins: object[] }}
     */
    static #symbol(rows, designator) {
        const home = rows.drawings[0] || rows.board
        const source = home?.source || rows.source || {}
        return {
            name: String(
                source.name || source.display_name || designator || 'Component'
            ),
            value: String(
                source.manufacturer_part_number ||
                    source.display_value ||
                    source.value ||
                    ''
            ),
            pins: (home?.elements || [])
                .filter(
                    (element) =>
                        element?.type === 'source_port' &&
                        element.source_component_id ===
                            source.source_component_id
                )
                .map((pin, index) => ({
                    ...pin,
                    name: String(
                        pin.name || pin.most_frequently_referenced_by_name || ''
                    ),
                    number:
                        pin.pin_number ??
                        (SelectedPartRows.pinNumber(pin) || index + 1)
                }))
        }
    }

    /**
     * Names the footprint, its pads, and its 3D models.
     * @param {{ source: object | null, board: { elements: object[], component: object } | null }} rows Rows found in the open documents.
     * @param {string} designator Selected component key.
     * @returns {{ name: string, component: object, pads: object[], models: object[] }}
     */
    static #footprint(rows, designator) {
        const source = rows.source || {}
        const component = rows.board?.component || {}
        const owned = (rows.board?.elements || []).filter(
            (element) =>
                element?.pcb_component_id &&
                element.pcb_component_id === component.pcb_component_id
        )
        return {
            name: String(
                component.metadata?.kicad_footprint?.footprintName ||
                    source.footprint ||
                    source.footprint_name ||
                    source.ftype ||
                    designator ||
                    'Component'
            ),
            component: {
                x: Number(component.center?.x) || 0,
                y: Number(component.center?.y) || 0,
                rotation: Number.parseFloat(component.rotation) || 0,
                layer: String(component.layer?.name || component.layer || '')
            },
            pads: owned
                .filter((element) =>
                    ['pcb_smtpad', 'pcb_plated_hole'].includes(element.type)
                )
                .map((pad, index) =>
                    SelectedPartCanonicalResolver.#pad(pad, index)
                ),
            models: owned
                .filter((element) => element.type === 'cad_component')
                .flatMap((model) =>
                    SelectedPartCanonicalResolver.#modelReferences(model)
                )
        }
    }

    /**
     * Sums up a pad.
     * @param {object} pad Pad or plated hole row.
     * @param {number} index Position in the footprint.
     * @returns {object}
     */
    static #pad(pad, index) {
        const diameter = Number(pad.outer_diameter ?? pad.radius * 2) || 1
        return {
            ...pad,
            number:
                SelectedPartRows.pinNumber(pad) ||
                pad.name ||
                String(index + 1),
            width:
                Number(pad.width ?? pad.outer_width ?? pad.rect_pad_width) ||
                diameter,
            height:
                Number(pad.height ?? pad.outer_height ?? pad.rect_pad_height) ||
                diameter
        }
    }

    /**
     * Lists the files that a CAD row names.
     * @param {object} model CAD component row.
     * @returns {{ name: string, path: string, relativePath: string, format: string, transform: null, raw: object }[]}
     */
    static #modelReferences(model) {
        const references = MODEL_FORMATS.map((format) => ({
            path: String(model[`model_${format}_url`] || '').trim(),
            format
        }))
        const asset = model.model_asset
        if (asset) {
            const path = String(
                asset.project_relative_path || asset.url || ''
            ).trim()
            references.push({
                path,
                relativePath: String(asset.project_relative_path || ''),
                format: path.split('.').at(-1).toLowerCase()
            })
        }
        return references
            .filter(({ path }) => path)
            .map(({ path, relativePath = path, format }) => ({
                name: path.split('/').at(-1),
                path,
                relativePath,
                format,
                transform: null,
                raw: model
            }))
    }

    /**
     * Creates one structured error.
     * @param {string} code Stable diagnostic code.
     * @param {string} message Diagnostic message.
     * @returns {{ severity: string, code: string, message: string }}
     */
    static #error(code, message) {
        return { severity: 'error', code, message }
    }
}
