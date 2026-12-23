import { EcadCircuitJsonContext } from '../ecad/EcadCircuitJsonContext.mjs'
import { EcadFormatRegistry } from '../ecad/EcadFormatRegistry.mjs'

/** Row lists of the panel by the element types they collect. */
const ROW_LISTS = Object.freeze({
    simulation_experiment: 'experiments',
    simulation_voltage_source: 'sources',
    simulation_current_source: 'sources',
    simulation_voltage_probe: 'probes',
    simulation_current_probe: 'probes',
    simulation_spice_subcircuit: 'spiceSubcircuits',
    simulation_oscilloscope_trace: 'scopeTraces',
    simulation_transient_voltage_graph: 'graphs',
    simulation_transient_current_graph: 'graphs'
})

/** Fields that name one end of a source or probe, the most exact first. */
const FIRST_END_FIELDS = Object.freeze([
    'positive_source_port_id',
    'positive_source_net_id',
    'signal_input_source_port_id',
    'signal_input_source_net_id',
    'terminal1_source_port_id',
    'terminal1_source_net_id',
    'positiveSourcePortId',
    'positive_port_id',
    'positive_net_id',
    'source_port_id'
])

/** Fields that name the other end of a source or probe. */
const SECOND_END_FIELDS = Object.freeze([
    'negative_source_port_id',
    'negative_source_net_id',
    'reference_input_source_port_id',
    'reference_input_source_net_id',
    'terminal2_source_port_id',
    'terminal2_source_net_id',
    'negativeSourcePortId',
    'negative_port_id',
    'negative_net_id',
    'reference_source_port_id'
])

/**
 * Collects the simulation rows of a document or worker result and names the
 * parts, pins and nets they point to.
 */
export class SimulationDocumentRows {
    /**
     * Collects simulation rows, once per loaded document.
     * @param {unknown} source Loaded document or simulation result.
     * @returns {{ experiments: object[], sources: object[], probes: object[], spiceSubcircuits: object[], scopeTraces: object[], graphs: object[], names: Map<string, string>, owners: Map<string, string> }}
     */
    static resolve(source) {
        if (!EcadFormatRegistry.isCanonicalDocument(source)) {
            return SimulationDocumentRows.#collect(
                SimulationDocumentRows.#resultRows(source)
            )
        }
        const context = EcadCircuitJsonContext.prepare(source)
        return context.getOrCreateDerived('simulation', 'rows-v1', () =>
            SimulationDocumentRows.#collect(context.model)
        )
    }

    /**
     * Returns the id of a simulation row.
     * @param {object} row Simulation row.
     * @returns {string}
     */
    static elementId(row) {
        return String(
            row?.[String(row?.type || '') + '_id'] ||
                row?.name ||
                'simulation_element'
        )
    }

    /**
     * Returns the name a row is shown with: its own, the one of the part it
     * stands for, or its id.
     * @param {object} row Simulation row.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected rows.
     * @returns {string}
     */
    static title(row, rows) {
        const own = String(row?.display_name || row?.name || '').trim()
        if (own) return own

        const partId =
            String(row?.source_component_id || '') ||
            SimulationDocumentRows.#commonOwner(row, rows)
        return rows.names.get(partId) || SimulationDocumentRows.elementId(row)
    }

    /**
     * Returns the names of both ends a source or probe is connected to.
     * @param {object} row Source or probe.
     * @param {{ names: Map<string, string> }} rows Collected rows.
     * @returns {string[]}
     */
    static ends(row, rows) {
        return SimulationDocumentRows.#endIds(row)
            .filter(Boolean)
            .map((id) => rows.names.get(id) || id)
    }

    /**
     * Returns the pins of a SPICE model with the pin each one belongs to.
     * @param {object} model SPICE model row.
     * @param {{ names: Map<string, string> }} rows Collected rows.
     * @returns {{ pins: string[], mappings: { pin: string, target: string }[] }}
     */
    static modelPins(model, rows) {
        const map =
            model.spice_pin_to_source_port_map ||
            model.port_map ||
            model.portMap ||
            model.pin_map ||
            model.pinMap ||
            model.pin_mappings
        const entries = Array.isArray(map)
            ? map.map((entry) => [
                  entry?.pin || entry?.name,
                  entry?.source_port_id || entry?.target || entry?.port
              ])
            : Object.entries(map && typeof map === 'object' ? map : {})
        const mappings = entries
            .map(([pin, target]) => ({
                pin: String(pin || '').trim(),
                target: String(target || '').trim()
            }))
            .filter(({ pin, target }) => pin && target)
            .map(({ pin, target }) => ({
                pin,
                target: rows.names.get(target) || target
            }))
        const listed = [model.pin_names, model.pins].find(Array.isArray) || []
        const pins = listed
            .map((pin) =>
                String(pin?.name ?? pin?.pin_name ?? pin ?? '').trim()
            )
            .filter(Boolean)

        return {
            pins: pins.length ? pins : mappings.map(({ pin }) => pin),
            mappings
        }
    }

    /**
     * Returns the rows of a simulation result or of plain element arrays.
     * @param {unknown} source Simulation result or document.
     * @returns {object[]}
     */
    static #resultRows(source) {
        return [
            EcadFormatRegistry.circuitJsonElementsForDocument(source),
            source?.simulationResultCircuitJson,
            source?.simulationCircuitJson,
            source?.simulation?.simulationResultCircuitJson,
            source?.simulation?.simulationCircuitJson
        ]
            .filter(Array.isArray)
            .flat()
    }

    /**
     * Sorts simulation rows by what the panel shows, each row once.
     * @param {object[]} elements Element rows.
     * @returns {{ experiments: object[], sources: object[], probes: object[], spiceSubcircuits: object[], scopeTraces: object[], graphs: object[], names: Map<string, string>, owners: Map<string, string> }}
     */
    static #collect(elements) {
        const rows = {
            experiments: [],
            sources: [],
            probes: [],
            spiceSubcircuits: [],
            scopeTraces: [],
            graphs: [],
            names: new Map(),
            owners: new Map()
        }
        const seen = new Set()
        for (const element of elements) {
            const list = ROW_LISTS[element?.type]
            if (!list) continue
            const key =
                element.type + ':' + SimulationDocumentRows.elementId(element)
            if (seen.has(key)) continue
            seen.add(key)
            rows[list].push(element)
        }
        // Most boards hold no simulation, so names are only read for the rest.
        if (seen.size) SimulationDocumentRows.#collectNames(elements, rows)
        return rows
    }

    /**
     * Reads the names of parts, nets and pins, and the part of every pin.
     * @param {object[]} elements Element rows.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected rows.
     * @returns {void}
     */
    static #collectNames(elements, rows) {
        const ports = []
        for (const element of elements) {
            if (element?.type === 'source_port') {
                ports.push(element)
            } else if (element?.type === 'source_component') {
                SimulationDocumentRows.#setName(
                    rows.names,
                    element.source_component_id,
                    element.name
                )
            } else if (element?.type === 'source_net') {
                SimulationDocumentRows.#setName(
                    rows.names,
                    element.source_net_id,
                    element.name
                )
            }
        }
        for (const port of ports) {
            const partId = String(port.source_component_id || '')
            const part = rows.names.get(partId)
            const pin = SimulationDocumentRows.#pinName(port)
            if (partId) rows.owners.set(String(port.source_port_id), partId)
            SimulationDocumentRows.#setName(
                rows.names,
                port.source_port_id,
                part && pin ? part + '.' + pin : ''
            )
        }
    }

    /**
     * Stores a name when both the id and the name are given.
     * @param {Map<string, string>} names Names by id.
     * @param {unknown} id Element id.
     * @param {unknown} name Element name.
     * @returns {void}
     */
    static #setName(names, id, name) {
        const label = String(name ?? '').trim()
        if (id && label) names.set(String(id), label)
    }

    /**
     * Returns the name of a pin; made-up names such as `pin1` give its number.
     * @param {object} port Source port row.
     * @returns {string}
     */
    static #pinName(port) {
        const name = String(port.name ?? '').trim()
        const number = String(port.pin_number ?? '').trim()
        const generic = /^(?:pin)?(\d+)$/iu.exec(name)
        return generic ? number || generic[1] : name || number
    }

    /**
     * Returns the part both ends of a row belong to, such as the source part a
     * voltage source stands for.
     * @param {object} row Simulation row.
     * @param {{ owners: Map<string, string> }} rows Collected rows.
     * @returns {string}
     */
    static #commonOwner(row, rows) {
        const [first, second] = SimulationDocumentRows.#endIds(row).map((id) =>
            rows.owners.get(id)
        )
        return first && first === second ? first : ''
    }

    /**
     * Returns the ids of both ends of a source or probe.
     * @param {object} row Source or probe.
     * @returns {string[]}
     */
    static #endIds(row) {
        return [FIRST_END_FIELDS, SECOND_END_FIELDS].map((fields) =>
            String(
                row?.[fields.find((field) => String(row?.[field] || ''))] || ''
            ).trim()
        )
    }
}
