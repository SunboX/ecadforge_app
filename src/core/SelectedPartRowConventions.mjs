/**
 * @typedef {object} RowConventions
 * @property {boolean} isYDown Whether `y` counts down on boards and sheets.
 * @property {number} sheetUnit Millimeters in one unit of a sheet.
 * @property {1 | -1} partTurn Sense of the rotation of a footprint, `1` for counter-clockwise as seen from the top.
 * @property {{ top: 1 | -1, bottom: 1 | -1 }} itemTurn Sense of the rotation of pads, holes, and texts by the side of their footprint.
 * @property {'x' | 'y'} flippedAxis Axis that turns over when a footprint moves to the bottom side.
 * @property {boolean} hasPadSides Whether the pads of a footprint on the bottom side state their own side.
 */

/** @type {RowConventions} */
const UPSTREAM = Object.freeze({
    isYDown: false,
    // The rows do not state the unit of a sheet. The converter to KiCad that
    // belongs to tscircuit enlarges sheets 15 times.
    sheetUnit: 15,
    partTurn: 1,
    itemTurn: Object.freeze({ top: 1, bottom: 1 }),
    flippedAxis: 'x',
    hasPadSides: true
})

/** @type {RowConventions} */
const KICAD = Object.freeze({
    isYDown: true,
    sheetUnit: 1,
    partTurn: 1,
    itemTurn: Object.freeze({ top: 1, bottom: -1 }),
    flippedAxis: 'y',
    hasPadSides: true
})

/** @type {RowConventions} */
const ALTIUM = Object.freeze({
    isYDown: true,
    // Sheets of Altium Designer count in steps of 10 mil.
    sheetUnit: 0.254,
    partTurn: -1,
    itemTurn: Object.freeze({ top: -1, bottom: -1 }),
    flippedAxis: 'x',
    // The rows of Altium boards name the top side for every pad.
    hasPadSides: false
})

/**
 * Tells how the rows of a document count. CircuitJSON counts `y` up. The
 * toolkits keep the direction and the angles of their source files instead,
 * and name the source in the project metadata.
 */
export class SelectedPartRowConventions {
    /**
     * Returns the conventions of a list of rows.
     * @param {object[]} elements CircuitJSON rows.
     * @returns {RowConventions}
     */
    static of(elements) {
        const software = String(
            elements.find(
                (element) => element?.type === 'source_project_metadata'
            )?.software_used_string || ''
        )
        if (/^kicad\b/iu.test(software)) return KICAD
        if (/^altium\b/iu.test(software)) return ALTIUM
        return UPSTREAM
    }
}
