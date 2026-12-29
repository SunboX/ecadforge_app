import { SelectedPartUnits } from './SelectedPartUnits.mjs'

/** @typedef {import('./SelectedPartUnits.mjs').DrawnUnit} DrawnUnit */

/** Kind of a text that shows the reference, where the rows tell the kind. */
const REFERENCE_KIND = 'Reference'

/** Letters that name the unit behind a reference, as in `U1A`. */
const UNIT_LETTERS = /^[A-Z]*$/u

/**
 * Writes the reference of a part into the rows of its symbol. A sheet that a
 * design shows several times draws the symbol with the reference of another
 * use, or with one that has no number.
 */
export class SelectedPartReferenceRows {
    /**
     * Replaces the reference that a sheet draws.
     * @param {object[]} rows Rows of the units on one sheet.
     * @param {DrawnUnit[]} drawings Drawings of the part.
     * @param {string} reference Reference of the part.
     * @returns {object[]} The same rows where they already have the reference.
     */
    static renamed(rows, drawings, reference) {
        const others = drawings.filter(({ source }) => {
            const name = SelectedPartReferenceRows.#text(source.name)
            return name && name !== reference
        })
        return others.length
            ? rows.map((row) => {
                  const drawing = others.find(
                      ({ component }) =>
                          row === component ||
                          SelectedPartUnits.isOwned(row, component)
                  )
                  if (!drawing) return row

                  const name = SelectedPartReferenceRows.#text(
                      drawing.source.name
                  )
                  return row.type === 'schematic_text'
                      ? SelectedPartReferenceRows.#label(row, name, reference)
                      : SelectedPartReferenceRows.#field(row, reference)
              })
            : rows
    }

    /**
     * Replaces the reference in a visible text. Letters behind it stay.
     * @param {object} row Text of the symbol.
     * @param {string} name Reference that the sheet draws.
     * @param {string} reference Reference of the part.
     * @returns {object}
     */
    static #label(row, name, reference) {
        const text = SelectedPartReferenceRows.#text(row.text)
        const kind = row.source_text_kind
        const letters = text.slice(name.length)
        const isReference =
            text.startsWith(name) &&
            (!kind || kind === REFERENCE_KIND) &&
            // Behind a mere prefix, letters may belong to any word.
            (SelectedPartUnits.isNumbered(name)
                ? UNIT_LETTERS.test(letters)
                : !letters)
        return isReference ? { ...row, text: reference + letters } : row
    }

    /**
     * Replaces the reference in the fields that a KiCad symbol states.
     * @param {object} row Row of the symbol.
     * @param {string} reference Reference of the part.
     * @returns {object}
     */
    static #field(row, reference) {
        const symbol = row.metadata?.kicad_symbol
        const field = symbol?.properties?.[REFERENCE_KIND]
        return field
            ? {
                  ...row,
                  metadata: {
                      ...row.metadata,
                      kicad_symbol: {
                          ...symbol,
                          properties: {
                              ...symbol.properties,
                              [REFERENCE_KIND]: { ...field, value: reference }
                          }
                      }
                  }
              }
            : row
    }

    /**
     * Converts an optional value to trimmed text.
     * @param {unknown} value Candidate value.
     * @returns {string}
     */
    static #text(value) {
        return String(value ?? '').trim()
    }
}
