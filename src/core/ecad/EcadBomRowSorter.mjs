import { EcadBomValueClassifier } from './EcadBomValueClassifier.mjs'

/**
 * Sorts grouped BOM rows by one column without mutating the source rows.
 */
export class EcadBomRowSorter {
    /** Column that orders a BOM until the user picks another one. */
    static get defaultSort() {
        return { column: 'designators', direction: 'asc' }
    }

    /**
     * Normalizes a requested sort against the columns a table offers.
     * @param {{ column?: string, direction?: string } | null | undefined} sort Requested sort.
     * @param {string[]} columnKeys Sortable column keys.
     * @returns {{ column: string, direction: 'asc' | 'desc' }}
     */
    static normalizeSort(sort, columnKeys) {
        const column = String(sort?.column || '')
        if (!columnKeys.includes(column)) return EcadBomRowSorter.defaultSort

        return {
            column,
            direction: sort?.direction === 'desc' ? 'desc' : 'asc'
        }
    }

    /**
     * Returns the sort that follows a click on one column header.
     * @param {{ column?: string, direction?: string } | null | undefined} sort Current sort.
     * @param {string} column Clicked column key.
     * @returns {{ column: string, direction: 'asc' | 'desc' }}
     */
    static toggleSort(sort, column) {
        const isSameColumn = String(sort?.column || '') === column
        return {
            column,
            direction:
                isSameColumn && sort?.direction !== 'desc' ? 'desc' : 'asc'
        }
    }

    /**
     * Returns rows ordered by one column. Equal rows keep designator order.
     * @param {object[]} rows BOM rows.
     * @param {{ column: string, direction: 'asc' | 'desc' }} sort Sort column and direction.
     * @returns {object[]}
     */
    static sort(rows, sort) {
        const direction = sort?.direction === 'desc' ? -1 : 1
        const column = String(sort?.column || 'designators')
        const entries = (Array.isArray(rows) ? rows : []).map((row, index) => {
            const designators = EcadBomRowSorter.#designators(row)
            return {
                row,
                index,
                designators,
                key:
                    column === 'designators'
                        ? null
                        : EcadBomRowSorter.#sortKey(row, column, designators)
            }
        })

        entries.sort((left, right) => {
            const designatorOrder = EcadBomRowSorter.#compareDesignators(
                left.designators,
                right.designators
            )
            const columnOrder =
                column === 'designators'
                    ? designatorOrder * direction
                    : EcadBomRowSorter.#compareKeys(
                          left.key,
                          right.key,
                          column,
                          direction
                      )
            return columnOrder || designatorOrder || left.index - right.index
        })
        return entries.map((entry) => entry.row)
    }

    /**
     * Precomputes the comparable key of one row for one column other than
     * the designator column.
     * @param {object} row BOM row.
     * @param {string} column Column key.
     * @param {string[]} designators Designators of the row.
     * @returns {unknown}
     */
    static #sortKey(row, column, designators) {
        if (column === 'quantity') {
            const quantity = Number(row?.quantity || designators.length || 0)
            return Number.isFinite(quantity) ? quantity : 0
        }
        if (column === 'value') {
            return EcadBomValueClassifier.classify(row?.value, {
                componentType: row?.componentType,
                designators
            })
        }
        return String(row?.[column] ?? '').trim()
    }

    /**
     * Compares two precomputed keys of one column other than the designator
     * column.
     * @param {any} left Left key.
     * @param {any} right Right key.
     * @param {string} column Column key.
     * @param {number} direction 1 for ascending and -1 for descending.
     * @returns {number}
     */
    static #compareKeys(left, right, column, direction) {
        if (column === 'quantity') return (left - right) * direction
        if (column === 'value') {
            return EcadBomValueClassifier.compare(left, right, direction)
        }
        // Rows without text close the list in both directions.
        if (!left !== !right) return left ? -1 : 1
        return EcadBomRowSorter.#compareText(left, right) * direction
    }

    /**
     * Compares two designator lists in natural order. This is the key of the
     * designator column and the tie-breaker of all other columns.
     * @param {string[]} left Left designators.
     * @param {string[]} right Right designators.
     * @returns {number}
     */
    static #compareDesignators(left, right) {
        const length = Math.min(left.length, right.length)
        for (let index = 0; index < length; index += 1) {
            const order = EcadBomRowSorter.#compareText(
                left[index],
                right[index]
            )
            if (order) return order
        }
        return left.length - right.length
    }

    /**
     * Compares text with numbers in natural order, so R2 precedes R10.
     * @param {string} left Left text.
     * @param {string} right Right text.
     * @returns {number}
     */
    static #compareText(left, right) {
        return left.localeCompare(right, undefined, {
            numeric: true,
            sensitivity: 'base'
        })
    }

    /**
     * Resolves the designators of one row.
     * @param {object} row BOM row.
     * @returns {string[]}
     */
    static #designators(row) {
        return Array.isArray(row?.designators)
            ? row.designators.map((designator) => String(designator).trim())
            : []
    }
}
