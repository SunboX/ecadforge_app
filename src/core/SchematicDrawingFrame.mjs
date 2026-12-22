import { CircuitJsonSchematicSvgRenderer } from 'circuitjson-toolkit/extensions'

/**
 * Brings the rows of a schematic to the points of its drawing. A sheet that
 * counts `y` up is drawn turned over, and its drawing states the sum of both
 * `y` values. All other drawings use sheet coordinates.
 */
export class SchematicDrawingFrame {
    /**
     * Reads the frame of a drawing.
     * @param {string} markup SVG markup.
     * @returns {number | null} Sum of a sheet `y` and its drawn `y`, or `null` for a drawing in sheet coordinates.
     */
    static ySum(markup) {
        const value = String(markup || '').match(
            /<svg\b[^>]*\sdata-schematic-y-sum="([^"]*)"/u
        )?.[1]
        const ySum = Number.parseFloat(value ?? '')

        return Number.isFinite(ySum) ? ySum : null
    }

    /**
     * Brings canonical rows to the places at which a drawing shows them.
     * @param {string} markup SVG markup of the drawing.
     * @param {object[]} rows Canonical rows.
     * @returns {object[]} Rows in the coordinates of the drawing.
     */
    static rows(markup, rows) {
        return CircuitJsonSchematicSvgRenderer.drawnRows(
            rows,
            SchematicDrawingFrame.ySum(markup)
        )
    }
}
