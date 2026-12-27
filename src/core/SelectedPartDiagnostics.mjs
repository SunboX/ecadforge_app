import { SelectedPartCircuitJson } from './SelectedPartCircuitJson.mjs'
import { SelectedPartRows } from './SelectedPartRows.mjs'

/** Pins that a message names before it only counts the others. */
const MAX_LISTED_PINS = 20

/**
 * Tells what the export of a part lacks because the open documents do not
 * state it.
 */
export class SelectedPartDiagnostics {
    /**
     * Lists the warnings about a part.
     * @param {{ reference: string, board: { elements: object[] } | null }} part Rows found in the open documents.
     * @param {object[]} model Joined rows of the part.
     * @param {boolean} hasStandIn Whether the format gets a box in place of a symbol that no sheet shows.
     * @returns {{ severity: string, code: string, message: string }[]}
     */
    static list({ reference, board }, model, hasStandIn) {
        const pads = board
            ? SelectedPartDiagnostics.#pads(reference, model)
            : []
        return [
            ...pads,
            ...SelectedPartDiagnostics.#pinNumbers(reference, model),
            // Without numbers of the pads no pin can have one.
            ...(pads.length
                ? []
                : SelectedPartDiagnostics.#pinPads(reference, model)),
            ...SelectedPartDiagnostics.#pictures(reference, model),
            ...SelectedPartDiagnostics.#symbol(reference, model, hasStandIn)
        ]
    }

    /**
     * Tells when the open board states no pads, or no numbers for them that
     * the pins of a symbol could have.
     * @param {string} reference Reference of the part.
     * @param {object[]} model Joined rows of the part.
     * @returns {object[]}
     */
    static #pads(reference, model) {
        if (!model.some((row) => SelectedPartRows.isPad(row))) {
            return model.some((row) => row.type === 'pcb_hole')
                ? []
                : SelectedPartDiagnostics.#warning(
                      'selected_part_pads_unavailable',
                      'No pads of ' +
                          reference +
                          ' were read from the open board, so the footprint has none.'
                  )
        }
        const { isApart, hasPadNumbers } =
            SelectedPartCircuitJson.pinsWithoutPad(model)
        return isApart && !hasPadNumbers
            ? SelectedPartDiagnostics.#warning(
                  'selected_part_pads_without_number',
                  'The open board states no numbers for the pads of ' +
                      reference +
                      ', so the symbol and the footprint are not connected.'
              )
            : []
    }

    /**
     * Names the pins of the symbol whose number is not known.
     * @param {string} reference Reference of the part.
     * @param {object[]} model Joined rows of the part.
     * @returns {object[]}
     */
    static #pinNumbers(reference, model) {
        const pins = SelectedPartCircuitJson.pinsWithoutNumber(model)
        return pins.length
            ? SelectedPartDiagnostics.#warning(
                  'selected_part_pins_without_number',
                  'No number is known for these pins of ' +
                      reference +
                      ': ' +
                      SelectedPartDiagnostics.#pinList(pins) +
                      '.'
              )
            : []
    }

    /**
     * Names the pins of the symbol for which the footprint has no pad.
     * @param {string} reference Reference of the part.
     * @param {object[]} model Joined rows of the part.
     * @returns {object[]}
     */
    static #pinPads(reference, model) {
        const { missing, isApart } =
            SelectedPartCircuitJson.pinsWithoutPad(model)
        if (!missing.length) return []
        return SelectedPartDiagnostics.#warning(
            'selected_part_pins_without_pad',
            isApart
                ? 'No pad of ' +
                      reference +
                      ' has the number of a pin, so the symbol and the footprint are not connected.'
                : 'The footprint of ' +
                      reference +
                      ' has no pads for these pins of the symbol: ' +
                      SelectedPartDiagnostics.#pinList(missing) +
                      '.'
        )
    }

    /**
     * Tells when the symbol shows pictures, whose files stay behind.
     * @param {string} reference Reference of the part.
     * @param {object[]} model Joined rows of the part.
     * @returns {object[]}
     */
    static #pictures(reference, model) {
        return SelectedPartCircuitJson.hasPictures(model)
            ? SelectedPartDiagnostics.#warning(
                  'selected_part_symbol_picture_unavailable',
                  'The export holds no pictures from the symbol of ' +
                      reference +
                      '.'
              )
            : []
    }

    /**
     * Tells when no open sheet shows the symbol.
     * @param {string} reference Reference of the part.
     * @param {object[]} model Joined rows of the part.
     * @param {boolean} hasStandIn Whether the format gets a box instead.
     * @returns {object[]}
     */
    static #symbol(reference, model, hasStandIn) {
        if (SelectedPartCircuitJson.hasSymbol(model)) return []
        const cause = 'No open schematic of this design shows ' + reference
        if (!hasStandIn) {
            return SelectedPartDiagnostics.#warning(
                'selected_part_symbol_unavailable',
                cause + ', so the export holds no symbol.'
            )
        }
        return SelectedPartDiagnostics.#warning(
            'selected_part_symbol_generated',
            cause +
                (model.some((row) => SelectedPartRows.isPad(row))
                    ? ', so its symbol is a box with the pins of the footprint.'
                    : ', so its symbol is an empty box.')
        )
    }

    /**
     * Lists pins for a message and counts those that would make it too long.
     * @param {string[]} pins Numbers or names of pins.
     * @returns {string}
     */
    static #pinList(pins) {
        const further = pins.length - MAX_LISTED_PINS
        return (
            pins.slice(0, MAX_LISTED_PINS).join(', ') +
            (further > 0 ? ', and ' + further + ' more' : '')
        )
    }

    /**
     * Creates one structured warning, as a list to join with others.
     * @param {string} code Stable diagnostic code.
     * @param {string} message Diagnostic message.
     * @returns {[{ severity: string, code: string, message: string }]}
     */
    static #warning(code, message) {
        return [{ severity: 'warning', code, message }]
    }
}
