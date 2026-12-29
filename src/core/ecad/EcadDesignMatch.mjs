import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadPartFacts } from './EcadPartFacts.mjs'
import { EcadPartValue } from './EcadPartValue.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'

/** Facts that name a part, and when two documents name the same one. */
const NAMES = {
    ids: (left, right) => left === right,
    footprints: (left, right) => left === right,
    values: (left, right) => EcadPartValue.isAlike(left, right)
}

/** Share of its pins that need a pad for a symbol to fit a footprint. */
const FITTING_SHARE = 0.5

/** Resistors and other parts with as many pins fit nearly every footprint. */
const COMMON_PIN_COUNT = 2

/** Doubts that together rule a sheet out. A single one may deceive. */
const ENOUGH_DOUBTS = 2

/**
 * A part that both documents have. Null stands for what one of them does not
 * state.
 * @typedef {object} SharedPart
 * @property {boolean | null} ids Whether both name the same symbol.
 * @property {boolean | null} footprints Whether the footprints have one name.
 * @property {boolean | null} values Whether the values may mean the same.
 * @property {number} pinCount Number of pins on the sheet.
 * @property {number | null} padShare Share of these pins that has a pad.
 */

/**
 * Tells whether a sheet draws the parts of a board. Every design has a `U1`,
 * so a reference alone may connect parts that have nothing in common.
 *
 * The part itself often proves little: it may have changed since the board was
 * made, and both documents write its value in their own way. Therefore all
 * parts that they share are compared.
 */
export class EcadDesignMatch {
    /** @type {{ board: object, sheet: object, documentModels: object[] }} */
    #documents

    /** @type {boolean} Whether the design has dropped the sheet. */
    #isDropped

    /** @type {Map<string, SharedPart> | null} Shared parts by their reference. */
    #sharedParts = null

    /** @type {{ isSame: boolean, isMisfit: boolean, doubts: number } | null} */
    #verdict = null

    /**
     * @param {object} board Board document.
     * @param {object} sheet Document that may draw the parts of the board.
     * @param {object[]} [documentModels] Open documents, whose boards may lie nearer to the sheet.
     * @param {boolean} [isDropped] Whether the design shows the sheet no more, as `EcadSheetUses` tells.
     */
    constructor(board, sheet, documentModels = [], isDropped = false) {
        this.#documents = { board, sheet, documentModels }
        this.#isDropped = isDropped
    }

    /**
     * Tells whether a reference clearly names different parts in the two
     * documents.
     * @param {string} reference Reference of the part.
     * @returns {boolean} False also where too little is known.
     */
    isOtherPart(reference) {
        const { board, sheet } = this.#documents
        if (board === sheet) return false
        const part = this.#parts().get(reference)
        if (!part || part.ids) return false

        // A sheet that was left behind keeps its references, while the design
        // gives them to other parts. Likeness proves nothing there.
        if (this.#isDropped) return true

        // The sheet of a design may be newer than its board, or drawn for
        // another version of it, so that single parts differ in everything.
        const isMisfit = part.padShare !== null && part.padShare < FITTING_SHARE
        if (isMisfit && EcadDesignMatch.#isDifferent(part)) return true

        this.#verdict ||= this.#judge()
        return (
            !this.#verdict.isSame &&
            ((isMisfit && this.#verdict.isMisfit) ||
                this.#verdict.doubts >= ENOUGH_DOUBTS)
        )
    }

    /**
     * Compares the parts that both documents have.
     * @returns {Map<string, SharedPart>} Comparisons by reference.
     */
    #parts() {
        if (this.#sharedParts) return this.#sharedParts

        const placed = EcadPartFacts.of(this.#documents.board)
        const drawn = EcadPartFacts.of(this.#documents.sheet)
        this.#sharedParts = new Map(
            [...drawn.keys()]
                .filter((reference) => placed.has(reference))
                .map((reference) => [
                    reference,
                    EcadDesignMatch.#compare(
                        placed.get(reference),
                        drawn.get(reference)
                    )
                ])
        )
        return this.#sharedParts
    }

    /**
     * Judges the documents by all parts that they share.
     * @returns {{ isSame: boolean, isMisfit: boolean, doubts: number }} Whether both show one design, whether the pins of the sheet do not fit the pads of the board, and how many kinds of doubts there are.
     */
    #judge() {
        const { board, sheet } = this.#documents
        const parts = [...this.#parts().values()]
        const count = (test) => parts.filter(test).length
        const alike = count(EcadDesignMatch.#isAlike)
        const misfits = count(
            ({ padShare }) => padShare !== null && padShare < 1
        )
        const fits = count(
            ({ padShare, pinCount }) =>
                padShare === 1 && pinCount > COMMON_PIN_COUNT
        )
        const isMisfit = misfits > 0 && misfits >= fits
        const doubts = [
            ...Object.keys(NAMES).map(
                (name) =>
                    count((part) => part[name] === false) >
                    count((part) => part[name] === true)
            ),
            isMisfit,
            // The board lacks most parts of the sheet.
            parts.length < EcadPartFacts.of(sheet).size / 2,
            EcadFormatRegistry.sourceFormatForDocument(board) !==
                EcadFormatRegistry.sourceFormatForDocument(sheet)
        ]
        return {
            isSame: alike > 0 && alike >= count(EcadDesignMatch.#isDifferent),
            isMisfit,
            doubts: doubts.filter(Boolean).length + this.#remoteness()
        }
    }

    /**
     * Rates the place of the sheet in the folders. A sheet that lies nearer to
     * another board, or shares its name, rather belongs to that one.
     * @returns {number} 1 for a doubt, -1 for a place that speaks for the sheet, and 0 for one that tells nothing.
     */
    #remoteness() {
        const { board, sheet, documentModels } = this.#documents
        const place = EcadDocumentType.fileName(sheet)
        const distance = EcadProjectPath.distance(
            EcadDocumentType.fileName(board),
            place
        )
        const isNearerToOther = documentModels.some(
            (other) =>
                other !== board &&
                other !== sheet &&
                EcadDocumentType.isPcb(other) &&
                !EcadDocumentType.isLibrary(other) &&
                EcadProjectPath.compareDistances(
                    EcadProjectPath.distance(
                        EcadDocumentType.fileName(other),
                        place
                    ),
                    distance
                ) < 0
        )
        if (isNearerToOther) return 1

        // Files that were opened one by one do not tell their folders.
        const isInFolder = EcadDocumentType.pathDepth(board) > 0 && !distance[0]
        return isInFolder ? -1 : 0
    }

    /**
     * Compares what two documents state about a part.
     * @param {{ ids: Set<string>, values: Set<string>, footprints: Set<string>, pins: Set<string> }} placed Part of the board.
     * @param {{ ids: Set<string>, values: Set<string>, footprints: Set<string>, pins: Set<string> }} drawn Part of the sheet.
     * @returns {SharedPart}
     */
    static #compare(placed, drawn) {
        const names = Object.entries(NAMES).map(([name, isSame]) => [
            name,
            placed[name].size && drawn[name].size
                ? [...placed[name]].some((left) =>
                      [...drawn[name]].some((right) => isSame(left, right))
                  )
                : null
        ])
        const pins = [...drawn.pins]
        return {
            ...Object.fromEntries(names),
            pinCount: pins.length,
            padShare:
                pins.length && placed.pins.size
                    ? pins.filter((pin) => placed.pins.has(pin)).length /
                      pins.length
                    : null
        }
    }

    /**
     * Tells whether at least one name of a part is the same.
     * @param {SharedPart} part Shared part.
     * @returns {boolean}
     */
    static #isAlike(part) {
        return Object.keys(NAMES).some((name) => part[name] === true)
    }

    /**
     * Tells whether the names of a part differ and none is the same.
     * @param {SharedPart} part Shared part.
     * @returns {boolean}
     */
    static #isDifferent(part) {
        return (
            !EcadDesignMatch.#isAlike(part) &&
            Object.keys(NAMES).some((name) => part[name] === false)
        )
    }
}
