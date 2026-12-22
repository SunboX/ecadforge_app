/**
 * Reads what a row tells of a text whose letters are holes in a filled area.
 */
export class SelectedPartAltiumInvertedText {
    /**
     * Returns the fields of an inverted text for the footprint library.
     * @param {Record<string, any>} row Row of a text, with lengths in millimeters.
     * @param {(length: number) => number} mil Converts millimeters into mil.
     * @returns {{ isInverted?: true, margin?: number, frame?: { width: number, height: number } }} Nothing for a plain text.
     */
    static of(row, mil) {
        if (row.is_knockout !== true) return {}
        const { source_frame_width: width, source_frame_height: height } = row
        if (width > 0 && height > 0) {
            return {
                isInverted: true,
                frame: { width: mil(width), height: mil(height) }
            }
        }

        // Altium Designer knows one margin for all sides.
        const margins = Object.values(row.knockout_padding ?? {})
            .map((margin) => Number.parseFloat(margin))
            .filter((margin) => margin >= 0)
        return {
            isInverted: true,
            ...(margins.length ? { margin: mil(Math.max(...margins)) } : {})
        }
    }
}
