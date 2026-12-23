import { SimulationDocumentRows } from '../core/simulation/SimulationDocumentRows.mjs'
import { SimulationGraphGeometry } from './SimulationGraphGeometry.mjs'
import { UiText } from './UiText.mjs'

/** Size of the drawing area of one chart. */
const CHART = Object.freeze({ width: 160, height: 56, padding: 6 })

/** Unit prefixes of shown values, the largest first. */
const UNIT_PREFIXES = Object.freeze([
    ['G', 1e9],
    ['M', 1e6],
    ['k', 1e3],
    ['', 1],
    ['m', 1e-3],
    ['µ', 1e-6],
    ['n', 1e-9],
    ['p', 1e-12]
])

/** Factors of unit prefixes in stated values such as `500 mV`. */
const PREFIX_FACTORS = Object.freeze({
    ...Object.fromEntries(UNIT_PREFIXES),
    u: 1e-6,
    μ: 1e-6
})

/** Texts of the wave shapes a source can have. */
const WAVE_SHAPE_KEYS = Object.freeze({
    sinewave: 'simulation.waveSine',
    square: 'simulation.waveSquare',
    triangle: 'simulation.waveTriangle',
    sawtooth: 'simulation.waveSawtooth'
})

/**
 * Renders simulation setups and transient graphs as compact sidebar charts.
 */
export class SimulationResultPanelRenderer {
    /**
     * Renders simulation results from a parsed document or worker result.
     * @param {object | object[]} source Parsed document or simulation result.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static render(source, translate = null) {
        const t = UiText.createTranslator(translate)
        const rows = SimulationDocumentRows.resolve(source)

        return (
            SimulationResultPanelRenderer.#renderSetup(rows, t) +
            SimulationResultPanelRenderer.#renderResults(rows, t)
        )
    }

    /**
     * Renders the transient graphs.
     * @param {{ graphs: object[] }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderResults(rows, t) {
        if (!rows.graphs.length) return ''
        return (
            '<section class="viewer-sidebar__simulation-results">' +
            SimulationResultPanelRenderer.#renderHeader(
                t('simulation.resultsTitle'),
                UiText.formatCount(
                    t,
                    rows.graphs.length,
                    'simulation.graphsOne',
                    'simulation.graphsOther'
                )
            ) +
            rows.graphs
                .map((graph) =>
                    SimulationResultPanelRenderer.#renderGraph(graph, rows, t)
                )
                .join('') +
            '</section>'
        )
    }

    /**
     * Renders simulation setup metadata.
     * @param {{ experiments: object[], sources: object[], probes: object[], spiceSubcircuits: object[], scopeTraces: object[] }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderSetup(rows, t) {
        const summary = SimulationResultPanelRenderer.#setupSummary(rows, t)
        if (!summary) return ''
        return (
            '<section class="viewer-sidebar__simulation-setup">' +
            SimulationResultPanelRenderer.#renderHeader(
                t('simulation.setupTitle'),
                summary
            ) +
            SimulationResultPanelRenderer.#renderExperiments(rows) +
            SimulationResultPanelRenderer.#renderSpiceSubcircuits(rows, t) +
            rows.sources
                .map((source) =>
                    SimulationResultPanelRenderer.#renderSource(source, rows, t)
                )
                .join('') +
            SimulationResultPanelRenderer.#renderProbes(rows) +
            SimulationResultPanelRenderer.#renderScopeTraces(rows, t) +
            '</section>'
        )
    }

    /**
     * Renders the heading of a simulation section.
     * @param {string} title Section title.
     * @param {string} summary Section summary.
     * @returns {string}
     */
    static #renderHeader(title, summary) {
        return (
            '<header><h4>' +
            SimulationResultPanelRenderer.#escapeHtml(title) +
            '</h4><span>' +
            SimulationResultPanelRenderer.#escapeHtml(summary) +
            '</span></header>'
        )
    }

    /**
     * Builds a count label of the most telling part of a setup.
     * @param {{ sources: object[], probes: object[], spiceSubcircuits: object[], scopeTraces: object[] }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string} Empty text without a setup.
     */
    static #setupSummary(rows, t) {
        const [list, one, other] =
            [
                [
                    rows.sources,
                    'simulation.sourcesOne',
                    'simulation.sourcesOther'
                ],
                [
                    rows.scopeTraces,
                    'simulation.tracesOne',
                    'simulation.tracesOther'
                ],
                [rows.probes, 'simulation.probesOne', 'simulation.probesOther'],
                [
                    rows.spiceSubcircuits,
                    'simulation.modelsOne',
                    'simulation.modelsOther'
                ]
            ].find(([candidates]) => candidates.length) || []
        return list ? UiText.formatCount(t, list.length, one, other) : ''
    }

    /**
     * Renders the names of the simulated experiments.
     * @param {{ experiments: object[] }} rows Collected simulation rows.
     * @returns {string}
     */
    static #renderExperiments(rows) {
        return SimulationResultPanelRenderer.#renderGroup(
            'viewer-sidebar__simulation-experiments',
            rows.experiments.map(
                (experiment) =>
                    '<span data-simulation-experiment-id="' +
                    SimulationResultPanelRenderer.#escapeHtml(
                        SimulationDocumentRows.elementId(experiment)
                    ) +
                    '">' +
                    SimulationResultPanelRenderer.#escapeHtml(
                        SimulationDocumentRows.title(experiment, rows)
                    ) +
                    '</span>'
            )
        )
    }

    /**
     * Renders one voltage or current source.
     * @param {object} source Simulation source element.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderSource(source, rows, t) {
        const kind = SimulationResultPanelRenderer.#sourceKind(source)
        return (
            '<article class="viewer-sidebar__simulation-source" data-simulation-source-id="' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.elementId(source)
            ) +
            '" data-simulation-source-kind="' +
            SimulationResultPanelRenderer.#escapeHtml(kind.toLowerCase()) +
            '"><strong>' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.title(source, rows)
            ) +
            '</strong><span>' +
            SimulationResultPanelRenderer.#escapeHtml(kind) +
            '</span>' +
            SimulationResultPanelRenderer.#renderLabels([
                SimulationResultPanelRenderer.#sourceValue(source, kind, t),
                SimulationResultPanelRenderer.#connection(source, rows)
            ]) +
            '</article>'
        )
    }

    /**
     * Renders the SPICE models of the simulated parts.
     * @param {{ spiceSubcircuits: object[] }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderSpiceSubcircuits(rows, t) {
        return SimulationResultPanelRenderer.#renderGroup(
            'viewer-sidebar__simulation-models',
            rows.spiceSubcircuits.map((model) =>
                SimulationResultPanelRenderer.#renderSpiceSubcircuit(
                    model,
                    rows,
                    t
                )
            )
        )
    }

    /**
     * Renders one SPICE model with its pins.
     * @param {object} model SPICE model element.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderSpiceSubcircuit(model, rows, t) {
        const { pins, mappings } = SimulationDocumentRows.modelPins(model, rows)
        return (
            '<article class="viewer-sidebar__simulation-model" data-simulation-spice-subcircuit-id="' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.elementId(model)
            ) +
            '"><strong>' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.title(model, rows)
            ) +
            '</strong><span>' +
            SimulationResultPanelRenderer.#escapeHtml(
                UiText.formatCount(
                    t,
                    pins.length,
                    'sidebar.pinCountOne',
                    'sidebar.pinCountOther'
                )
            ) +
            '</span>' +
            mappings
                .map(
                    ({ pin, target }) =>
                        '<code>' +
                        SimulationResultPanelRenderer.#escapeHtml(
                            pin + ' -> ' + target
                        ) +
                        '</code>'
                )
                .join('') +
            '</article>'
        )
    }

    /**
     * Renders the voltage and current probes.
     * @param {{ probes: object[] }} rows Collected simulation rows.
     * @returns {string}
     */
    static #renderProbes(rows) {
        return SimulationResultPanelRenderer.#renderGroup(
            'viewer-sidebar__simulation-probes',
            rows.probes.map((probe) => {
                const connection = SimulationResultPanelRenderer.#connection(
                    probe,
                    rows
                )
                return (
                    '<span data-simulation-probe-id="' +
                    SimulationResultPanelRenderer.#escapeHtml(
                        SimulationDocumentRows.elementId(probe)
                    ) +
                    '" data-simulation-probe-type="' +
                    (probe.type === 'simulation_current_probe'
                        ? 'current'
                        : 'voltage') +
                    '"><strong>' +
                    SimulationResultPanelRenderer.#escapeHtml(
                        SimulationDocumentRows.title(probe, rows)
                    ) +
                    '</strong>' +
                    (connection
                        ? ' ' +
                          SimulationResultPanelRenderer.#escapeHtml(connection)
                        : '') +
                    '</span>'
                )
            })
        )
    }

    /**
     * Renders the display settings of oscilloscope traces.
     * @param {{ scopeTraces: object[] }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderScopeTraces(rows, t) {
        return SimulationResultPanelRenderer.#renderGroup(
            'viewer-sidebar__simulation-scope-traces',
            rows.scopeTraces.map((trace) =>
                SimulationResultPanelRenderer.#renderScopeTrace(trace, rows, t)
            )
        )
    }

    /**
     * Renders one oscilloscope trace.
     * @param {object} trace Oscilloscope trace element.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderScopeTrace(trace, rows, t) {
        const graphType = SimulationResultPanelRenderer.#scopeGraphType(trace)
        return (
            '<article class="viewer-sidebar__simulation-scope-trace" data-simulation-oscilloscope-trace-id="' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.elementId(trace)
            ) +
            '" data-simulation-oscilloscope-reference-id="' +
            SimulationResultPanelRenderer.#escapeHtml(
                trace.simulation_transient_voltage_graph_id ||
                    trace.simulation_transient_current_graph_id ||
                    trace.simulation_voltage_probe_id ||
                    trace.simulation_current_probe_id
            ) +
            '" data-simulation-oscilloscope-trace-type="' +
            graphType +
            '"' +
            SimulationResultPanelRenderer.#colorStyle(trace) +
            '><strong>' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.title(trace, rows)
            ) +
            '</strong>' +
            SimulationResultPanelRenderer.#renderLabels([
                SimulationResultPanelRenderer.#scopeScale(trace, graphType),
                SimulationResultPanelRenderer.#scopeCenter(trace, graphType, t),
                SimulationResultPanelRenderer.#scopeOffset(trace)
            ]) +
            '</article>'
        )
    }

    /**
     * Renders one graph element.
     * @param {object} graph Transient graph element.
     * @param {{ names: Map<string, string>, owners: Map<string, string> }} rows Collected simulation rows.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #renderGraph(graph, rows, t) {
        const graphType =
            graph.type === 'simulation_transient_current_graph'
                ? 'current'
                : 'voltage'
        const title = SimulationResultPanelRenderer.#escapeHtml(
            SimulationDocumentRows.title(graph, rows)
        )
        const samples = SimulationGraphGeometry.samples(graph)

        return (
            '<article class="viewer-sidebar__simulation-graph" data-simulation-graph-id="' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationDocumentRows.elementId(graph)
            ) +
            '" data-simulation-graph-type="' +
            graphType +
            '"' +
            SimulationResultPanelRenderer.#colorStyle(graph) +
            '>' +
            '<div class="viewer-sidebar__simulation-graph-header"><strong>' +
            title +
            '</strong><span>' +
            SimulationResultPanelRenderer.#escapeHtml(
                SimulationResultPanelRenderer.#rangeLabel(samples, graphType, t)
            ) +
            '</span></div>' +
            '<svg viewBox="0 0 ' +
            CHART.width +
            ' ' +
            CHART.height +
            '" preserveAspectRatio="none" role="img" aria-label="' +
            title +
            '">' +
            '<polyline points="' +
            SimulationGraphGeometry.points(samples, CHART) +
            '"></polyline></svg>' +
            '</article>'
        )
    }

    /**
     * Renders a group of entries, or nothing without entries.
     * @param {string} className Group class name.
     * @param {string[]} entries Entry markup.
     * @returns {string}
     */
    static #renderGroup(className, entries) {
        return entries.length
            ? '<div class="' + className + '">' + entries.join('') + '</div>'
            : ''
    }

    /**
     * Renders the labels that are given.
     * @param {string[]} labels Label texts.
     * @returns {string}
     */
    static #renderLabels(labels) {
        return labels
            .filter(Boolean)
            .map(
                (label) =>
                    '<span>' +
                    SimulationResultPanelRenderer.#escapeHtml(label) +
                    '</span>'
            )
            .join('')
    }

    /**
     * Returns the style attribute for the own color of a trace or graph.
     * @param {{ color?: string }} row Trace or graph.
     * @returns {string}
     */
    static #colorStyle(row) {
        const color = String(row.color || '').trim()
        // Only plain color values; everything else could add other styles.
        return /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d\s.,%/]+\))$/iu.test(
            color
        )
            ? ' style="--simulation-trace-color:' + color + '"'
            : ''
    }

    /**
     * Returns whether a source gives direct or alternating current.
     * @param {object} source Simulation source element.
     * @returns {string}
     */
    static #sourceKind(source) {
        const stated = String(
            source.source_type || source.sourceType || source.kind || ''
        )
            .trim()
            .toUpperCase()
        return stated || (source.is_dc_source === false ? 'AC' : 'DC')
    }

    /**
     * Returns the voltage or current of a source; alternating ones also have
     * a swing, a frequency and a shape.
     * @param {object} source Simulation source element.
     * @param {string} kind Source kind.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #sourceValue(source, kind, t) {
        const isCurrent = source.type === 'simulation_current_source'
        const unit = isCurrent ? 'A' : 'V'
        const level = isCurrent
            ? (source.current ?? source.current_amps)
            : (source.voltage ?? source.voltage_volts)
        const swing = isCurrent
            ? source.peak_to_peak_current
            : source.peak_to_peak_voltage
        const alternating = kind !== 'DC'
        const labels = [
            [level, unit, ''],
            [alternating ? swing : null, unit, 'pp'],
            [alternating ? source.frequency : null, 'Hz', '']
        ].map(([value, valueUnit, suffix]) => {
            const number = SimulationResultPanelRenderer.#quantity(value)
            return Number.isFinite(number)
                ? SimulationResultPanelRenderer.#formatQuantity(
                      number,
                      valueUnit
                  ) + suffix
                : ''
        })
        const shape = alternating ? String(source.wave_shape || '') : ''
        labels.push(WAVE_SHAPE_KEYS[shape] ? t(WAVE_SHAPE_KEYS[shape]) : shape)
        return labels.filter(Boolean).join(' · ')
    }

    /**
     * Returns what a source or probe is connected to.
     * @param {object} row Source or probe element.
     * @param {{ names: Map<string, string> }} rows Collected simulation rows.
     * @returns {string}
     */
    static #connection(row, rows) {
        return SimulationDocumentRows.ends(row, rows).join(' -> ')
    }

    /**
     * Resolves whether a trace displays voltage or current.
     * @param {object} trace Oscilloscope trace element.
     * @returns {'voltage' | 'current'}
     */
    static #scopeGraphType(trace) {
        return trace.simulation_transient_current_graph_id ||
            trace.simulation_current_probe_id ||
            trace.amps_per_div !== undefined
            ? 'current'
            : 'voltage'
    }

    /**
     * Builds a scope scale label.
     * @param {object} trace Oscilloscope trace element.
     * @param {'voltage' | 'current'} graphType Trace type.
     * @returns {string}
     */
    static #scopeScale(trace, graphType) {
        const value =
            graphType === 'current' ? trace.amps_per_div : trace.volts_per_div
        return value === undefined
            ? ''
            : SimulationResultPanelRenderer.#formatLevel(
                  Number(value),
                  graphType
              ) + '/div'
    }

    /**
     * Builds a scope center label.
     * @param {object} trace Oscilloscope trace element.
     * @param {'voltage' | 'current'} graphType Trace type.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #scopeCenter(trace, graphType, t) {
        return trace.display_center_value === undefined
            ? ''
            : UiText.format(t, 'simulation.center', {
                  value: SimulationResultPanelRenderer.#formatLevel(
                      Number(trace.display_center_value),
                      graphType
                  )
              })
    }

    /**
     * Builds a scope offset label.
     * @param {object} trace Oscilloscope trace element.
     * @returns {string}
     */
    static #scopeOffset(trace) {
        const value = Number(trace.display_center_offset_divs ?? NaN)
        return Number.isFinite(value)
            ? (value > 0 ? '+' : '') +
                  SimulationResultPanelRenderer.#formatNumber(value) +
                  ' div'
            : ''
    }

    /**
     * Returns the lowest and highest value of a graph.
     * @param {{ time: number, value: number }[]} samples Graph samples.
     * @param {'voltage' | 'current'} graphType Graph type.
     * @param {(key: string) => string} t Translation lookup.
     * @returns {string}
     */
    static #rangeLabel(samples, graphType, t) {
        if (!samples.length) return t('simulation.noSamples')
        const { min, max } = SimulationGraphGeometry.range(samples, 'value')
        // Both ends in the same steps, so noise around zero is shown as zero.
        const size = Math.max(Math.abs(min), Math.abs(max))
        const step = size ? 10 ** (Math.floor(Math.log10(size)) - 3) : 1
        const labels = new Set(
            [min, max].map((value) =>
                SimulationResultPanelRenderer.#formatLevel(
                    Math.round(value / step) * step,
                    graphType
                )
            )
        )
        return [...labels].join(' … ')
    }

    /**
     * Formats a voltage or current.
     * @param {number} value Volts or amperes.
     * @param {'voltage' | 'current'} graphType Graph type.
     * @returns {string}
     */
    static #formatLevel(value, graphType) {
        return SimulationResultPanelRenderer.#formatQuantity(
            value,
            graphType === 'current' ? 'A' : 'V'
        )
    }

    /**
     * Formats a value with the unit prefix that suits its size.
     * @param {number} value Value in the base unit.
     * @param {string} unit Base unit.
     * @returns {string}
     */
    static #formatQuantity(value, unit) {
        const size = Math.abs(Number(value))
        if (!Number.isFinite(size) || size === 0) return '0 ' + unit
        // Rounding first keeps 0.99999 from being shown as 1000 of the next.
        const rounded = Number(size.toPrecision(4))
        const [prefix, factor] =
            UNIT_PREFIXES.find(([, candidate]) => rounded >= candidate) ||
            UNIT_PREFIXES[UNIT_PREFIXES.length - 1]
        return (
            SimulationResultPanelRenderer.#formatNumber(value / factor) +
            ' ' +
            prefix +
            unit
        )
    }

    /**
     * Reads a number or a stated value such as `500 mV` or `1.5kHz`.
     * @param {unknown} value Raw value.
     * @returns {number}
     */
    static #quantity(value) {
        if (typeof value === 'number') return value
        const parts =
            /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([GMkmuµμnp]?)(?:V|A|Hz)?\s*$/u.exec(
                String(value ?? '')
            )
        return parts ? Number(parts[1]) * PREFIX_FACTORS[parts[2]] : NaN
    }

    /**
     * Formats a number with four digits at most.
     * @param {number} value Numeric value.
     * @returns {string}
     */
    static #formatNumber(value) {
        const number = Number(value)
        return Number.isFinite(number)
            ? String(Number(number.toPrecision(4)))
            : '0'
    }

    /**
     * Escapes text for HTML.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('"', '&quot;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
    }
}
