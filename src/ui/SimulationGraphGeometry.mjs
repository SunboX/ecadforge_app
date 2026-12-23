/** More samples than this many per column of a chart cannot be told apart. */
const SAMPLES_PER_COLUMN = 4

/**
 * Lays out the samples of transient graphs in a chart of fixed size.
 */
export class SimulationGraphGeometry {
    /**
     * Returns the samples of a graph with the time of each one.
     * @param {object} graph Transient graph element.
     * @returns {{ time: number, value: number }[]}
     */
    static samples(graph) {
        const values = Array.isArray(graph?.voltage_levels)
            ? graph.voltage_levels
            : graph?.current_levels
        if (!Array.isArray(values)) return []

        // Samples without own times are taken in even steps.
        const times =
            Array.isArray(graph.timestamps_ms) &&
            graph.timestamps_ms.length === values.length
                ? graph.timestamps_ms
                : null
        const samples = []
        for (let index = 0; index < values.length; index += 1) {
            const value = SimulationGraphGeometry.#number(values[index])
            const time = times
                ? SimulationGraphGeometry.#number(times[index])
                : index
            if (Number.isFinite(value) && Number.isFinite(time)) {
                samples.push({ time, value })
            }
        }
        return samples
    }

    /**
     * Returns the lowest and highest number of a sample field.
     * @param {{ time: number, value: number }[]} samples Graph samples.
     * @param {'time' | 'value'} field Sample field.
     * @returns {{ min: number, max: number }}
     */
    static range(samples, field) {
        // A loop, since long graphs hold more samples than a call takes.
        let min = Infinity
        let max = -Infinity
        for (const sample of samples) {
            if (sample[field] < min) min = sample[field]
            if (sample[field] > max) max = sample[field]
        }
        return { min, max }
    }

    /**
     * Builds the points of a line that fills the chart in both directions.
     * @param {{ time: number, value: number }[]} samples Graph samples.
     * @param {{ width: number, height: number, padding: number }} chart Chart size.
     * @returns {string}
     */
    static points(samples, chart) {
        if (!samples.length) return ''
        const time = SimulationGraphGeometry.range(samples, 'time')
        const value = SimulationGraphGeometry.range(samples, 'value')
        const width = chart.width - chart.padding * 2
        const height = chart.height - chart.padding * 2
        const place = (number, range) =>
            range.max > range.min
                ? (number - range.min) / (range.max - range.min)
                : 0.5
        const points = samples.map((sample) => ({
            x: chart.padding + place(sample.time, time) * width,
            y: chart.padding + (1 - place(sample.value, value)) * height
        }))
        // A single moment holds one value for the whole chart.
        const line =
            time.max > time.min
                ? SimulationGraphGeometry.#visiblePoints(points, chart)
                : [chart.padding, chart.width - chart.padding].map((x) => ({
                      x,
                      y: points[points.length - 1].y
                  }))

        return line
            .map(
                (point) =>
                    SimulationGraphGeometry.#round(point.x) +
                    ',' +
                    SimulationGraphGeometry.#round(point.y)
            )
            .join(' ')
    }

    /**
     * Keeps the first, lowest, highest and last point of every chart column,
     * so long graphs keep all their peaks in a short line.
     * @param {{ x: number, y: number }[]} points Points in time order.
     * @param {{ width: number }} chart Chart size.
     * @returns {{ x: number, y: number }[]}
     */
    static #visiblePoints(points, chart) {
        if (points.length <= chart.width * SAMPLES_PER_COLUMN) return points

        const kept = []
        let start = 0
        while (start < points.length) {
            const column = Math.floor(points[start].x)
            let lowest = start
            let highest = start
            let end = start
            while (
                end + 1 < points.length &&
                Math.floor(points[end + 1].x) === column
            ) {
                end += 1
                if (points[end].y < points[lowest].y) lowest = end
                if (points[end].y > points[highest].y) highest = end
            }
            const indexes = new Set(
                [start, lowest, highest, end].sort((a, b) => a - b)
            )
            for (const index of indexes) kept.push(points[index])
            start = end + 1
        }
        return kept
    }

    /**
     * Reads one sample number; empty entries are no samples.
     * @param {unknown} value Raw entry.
     * @returns {number}
     */
    static #number(value) {
        return value === null || value === '' ? NaN : Number(value)
    }

    /**
     * Rounds a chart coordinate.
     * @param {number} value Coordinate.
     * @returns {number}
     */
    static #round(value) {
        return Math.round(value * 100) / 100
    }
}
