/**
 * @typedef {object} RowConventions
 * @property {boolean} isYDown Whether `y` counts down on boards and sheets.
 * @property {number} sheetUnit Millimeters in one unit of a sheet.
 * @property {1 | -1} partTurn Sense of the rotation of a footprint, `1` for counter-clockwise as seen from the top.
 * @property {{ top: 1 | -1, bottom: 1 | -1 }} itemTurn Sense of the rotation of pads and holes by the side of their footprint, and of texts by their own side.
 * @property {'x' | 'y'} flippedAxis Axis that turns over when a footprint moves to the bottom side.
 * @property {boolean} mirrorsSidelessTexts Whether a footprint on the bottom side has its texts mirrored on layers that belong to no side too.
 * @property {boolean} swapsInnerLayers Whether a footprint on the bottom side has the inner layers of its library in reverse order.
 * @property {TextPlace} textPlace How texts of a board stand at their place.
 */

/**
 * Lengths are parts of the text size, unless they belong to the pen.
 * @typedef {object} TextPlace
 * @property {number} line Height of a line.
 * @property {number} strokeDrop How far letters of the stroke font reach below the base line.
 * @property {number} penLift How far their pen lifts them, as a part of its width.
 * @property {number} strokeInset Room between the place and the first or last letter of the stroke font.
 * @property {number} penInset Room that their pen adds to it, as a part of its width.
 * @property {number} fontInset Usual room between the place and the first or last letter of any other font.
 */

/**
 * Texts whose place is a corner or the middle of their capital letters.
 * @type {TextPlace}
 */
const PLAIN_PLACE = Object.freeze({
    line: 1,
    strokeDrop: 0,
    penLift: 0,
    strokeInset: 0,
    penInset: 0,
    fontInset: 0
})

/**
 * KiCad aligns lines, which are higher than their letters. The room above the
 * letters belongs to the line, but not to a text that hangs from its top. The
 * stroke font counts in steps of 1/21. It begins one step too low, and most of
 * its letters have four steps of room on both sides.
 * @type {TextPlace}
 */
const KICAD_PLACE = Object.freeze({
    line: 1.17,
    strokeDrop: 1 / 21,
    penLift: 0.052,
    strokeInset: 4 / 21,
    penInset: 0.66,
    fontInset: 0.06
})

/** @type {RowConventions} */
const UPSTREAM = Object.freeze({
    isYDown: false,
    // The rows do not state the unit of a sheet. The converter to KiCad that
    // belongs to tscircuit enlarges sheets 15 times.
    sheetUnit: 15,
    partTurn: 1,
    itemTurn: Object.freeze({ top: 1, bottom: 1 }),
    flippedAxis: 'x',
    mirrorsSidelessTexts: true,
    swapsInnerLayers: false,
    textPlace: PLAIN_PLACE
})

/** @type {RowConventions} */
const KICAD = Object.freeze({
    isYDown: true,
    sheetUnit: 1,
    partTurn: 1,
    itemTurn: Object.freeze({ top: 1, bottom: -1 }),
    flippedAxis: 'y',
    // KiCad mirrors texts on layers of a side and on copper only.
    mirrorsSidelessTexts: false,
    swapsInnerLayers: true,
    textPlace: KICAD_PLACE
})

/** @type {RowConventions} */
const ALTIUM = Object.freeze({
    isYDown: true,
    // Sheets of Altium Designer count in steps of 10 mil.
    sheetUnit: 0.254,
    partTurn: -1,
    itemTurn: Object.freeze({ top: -1, bottom: -1 }),
    flippedAxis: 'x',
    mirrorsSidelessTexts: true,
    swapsInnerLayers: false,
    textPlace: PLAIN_PLACE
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
        ).trim()
        // The names that the toolkits state. The exporter to KiCad reads rows
        // the same way, and other tools may have `kicad` in their name too.
        if (/^kicad$/iu.test(software)) return KICAD
        if (/^altium designer$/iu.test(software)) return ALTIUM
        return UPSTREAM
    }
}
