import { UiIcon } from '../../UiIcon.mjs'
import { EcadBomRowAttributes } from './EcadBomRowAttributes.mjs'
import { EcadBomRowSorter } from './EcadBomRowSorter.mjs'
import { EcadPartSearchMatcher } from './EcadPartSearchMatcher.mjs'

const TRANSLATION_FALLBACKS = {
    'bom.designators': 'Designators',
    'bom.empty': 'No BOM rows were recovered from this file.',
    'bom.noMatches': 'No BOM rows match your search.',
    'bom.pattern': 'Pattern',
    'bom.quantity': 'Qty',
    'bom.search': 'Search BOM',
    'bom.sortBy': 'Sort by {column}',
    'bom.source': 'Source',
    'bom.value': 'Value',
    'preview.groupedRowsOne': '{count} grouped row',
    'preview.groupedRowsOther': '{count} grouped rows',
    'view.bom': 'BOM'
}

/**
 * Renders app-localized BOM markup independently from format dispatch.
 */
export class EcadLocalizedBomRenderer {
    /**
     * Renders localized BOM rows with a search field and sortable columns.
     * A picture of the table, as on the landing page, is not interactive and
     * has neither of them.
     * @param {object[]} rows BOM rows.
     * @param {{ isKiCad?: boolean, interactive?: boolean, selectedComponentKey?: string, sort?: { column?: string, direction?: string } | null, searchIndex?: { get: (row: object) => string | undefined } | null, translate: (key: string) => string }} options Render options.
     * @returns {string}
     */
    static render(rows, options) {
        const normalizedRows = Array.isArray(rows) ? rows : []
        const isKiCad = options?.isKiCad === true
        const translate = options.translate
        const selectedComponentKey = String(
            options?.selectedComponentKey || ''
        ).trim()

        if (!normalizedRows.length) {
            return EcadLocalizedBomRenderer.#empty(isKiCad, translate)
        }

        const columnKeys = EcadLocalizedBomRenderer.#columnKeys(isKiCad)
        const sort = EcadBomRowSorter.normalizeSort(options?.sort, columnKeys)
        const interactive = options?.interactive !== false
        const countMarkup = EcadLocalizedBomRenderer.#count(
            normalizedRows.length
        )
        const plainTableMarkup = EcadLocalizedBomRenderer.#table(
            EcadBomRowSorter.sort(normalizedRows, sort),
            columnKeys,
            translate,
            selectedComponentKey,
            interactive ? sort : null,
            options?.searchIndex || null
        )
        const tableMarkup = !interactive
            ? plainTableMarkup
            : plainTableMarkup +
              '<p class="bom-panel__no-matches" data-bom-no-matches hidden>' +
              EcadLocalizedBomRenderer.#escape(
                  EcadLocalizedBomRenderer.#translate(
                      translate,
                      'bom.noMatches'
                  )
              ) +
              '</p>'
        // KiCad tables have no panel header, so the toolbar shows the count.
        if (isKiCad) {
            return interactive
                ? EcadLocalizedBomRenderer.#toolbar(
                      translate,
                      '<p class="bom-panel__count">' + countMarkup + '</p>'
                  ) + tableMarkup
                : tableMarkup
        }

        return (
            '<section class="bom-panel"><header class="bom-panel__header"><h3>' +
            EcadLocalizedBomRenderer.#escape(
                EcadLocalizedBomRenderer.#translate(translate, 'view.bom')
            ) +
            '</h3><p>' +
            EcadLocalizedBomRenderer.#escape(
                EcadLocalizedBomRenderer.#translate(
                    translate,
                    normalizedRows.length === 1
                        ? 'preview.groupedRowsOne'
                        : 'preview.groupedRowsOther'
                )
            ).replace('{count}', () => countMarkup) +
            '</p></header>' +
            (interactive
                ? EcadLocalizedBomRenderer.#toolbar(translate, '')
                : '') +
            tableMarkup +
            '</section>'
        )
    }

    /**
     * Renders the row count. The panel rewrites it to "matches / total"
     * while a search is active.
     * @param {number} rowCount Number of BOM rows.
     * @returns {string}
     */
    static #count(rowCount) {
        return (
            '<span data-bom-count data-bom-total="' +
            rowCount +
            '" aria-live="polite">' +
            rowCount +
            '</span>'
        )
    }

    /**
     * Renders the search field.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {string} trailingMarkup Markup shown next to the search field.
     * @returns {string}
     */
    static #toolbar(translate, trailingMarkup) {
        const label = EcadLocalizedBomRenderer.#escape(
            EcadLocalizedBomRenderer.#translate(translate, 'bom.search')
        )
        return (
            '<div class="bom-panel__toolbar"><label class="bom-panel__search">' +
            '<span class="sr-only">' +
            label +
            '</span>' +
            UiIcon.render('search') +
            '<input type="search" data-bom-filter placeholder="' +
            label +
            '" aria-label="' +
            label +
            '"></label>' +
            trailingMarkup +
            '</div>'
        )
    }

    /**
     * Renders an empty BOM message.
     * @param {boolean} isKiCad Whether KiCad wrapper classes are required.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #empty(isKiCad, translate) {
        const className = isKiCad ? 'bom-empty' : 'altium-renderer-empty'
        return (
            '<section class="' +
            className +
            '">' +
            EcadLocalizedBomRenderer.#escape(
                EcadLocalizedBomRenderer.#translate(translate, 'bom.empty')
            ) +
            '</section>'
        )
    }

    /**
     * Renders a localized BOM table.
     * @param {object[]} rows Sorted BOM rows.
     * @param {string[]} columnKeys Ordered column keys.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {string} selectedComponentKey Selected component key.
     * @param {{ column: string, direction: 'asc' | 'desc' } | null} sort Active sort, or null for a table that is not interactive.
     * @param {{ get: (row: object) => string | undefined } | null} searchIndex Search text by row.
     * @returns {string}
     */
    static #table(
        rows,
        columnKeys,
        translate,
        selectedComponentKey,
        sort,
        searchIndex
    ) {
        const headerMarkup = columnKeys
            .map((columnKey) =>
                EcadLocalizedBomRenderer.#headerCell(columnKey, translate, sort)
            )
            .join('')
        const bodyMarkup = rows
            .map((row) =>
                EcadLocalizedBomRenderer.#row(
                    row,
                    columnKeys,
                    selectedComponentKey,
                    searchIndex,
                    Boolean(sort)
                )
            )
            .join('')

        return (
            '<table class="bom-table"><thead><tr>' +
            headerMarkup +
            '</tr></thead><tbody>' +
            bodyMarkup +
            '</tbody></table>'
        )
    }

    /**
     * Renders one header cell whose button sorts the table by its column.
     * @param {string} columnKey BOM column key.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {{ column: string, direction: 'asc' | 'desc' } | null} sort Active sort, or null for a cell without a button.
     * @returns {string}
     */
    static #headerCell(columnKey, translate, sort) {
        const label = EcadLocalizedBomRenderer.#translate(
            translate,
            'bom.' + columnKey
        )
        if (!sort) {
            return (
                '<th scope="col">' +
                EcadLocalizedBomRenderer.#escape(label) +
                '</th>'
            )
        }

        const title = EcadLocalizedBomRenderer.#translate(
            translate,
            'bom.sortBy'
        ).replace('{column}', label)
        const direction =
            sort.column !== columnKey
                ? null
                : sort.direction === 'desc'
                  ? 'descending'
                  : 'ascending'
        const ariaSort = direction ? ' aria-sort="' + direction + '"' : ''
        const icon =
            direction === 'ascending'
                ? 'arrow-up'
                : direction === 'descending'
                  ? 'arrow-down'
                  : 'selector'

        return (
            '<th scope="col"' +
            ariaSort +
            '><button type="button" class="bom-table__sort" data-bom-sort="' +
            EcadLocalizedBomRenderer.#escape(columnKey) +
            '" title="' +
            EcadLocalizedBomRenderer.#escape(title) +
            '">' +
            EcadLocalizedBomRenderer.#escape(label) +
            UiIcon.render(icon, 'icon bom-table__sort-indicator', 18) +
            '</button></th>'
        )
    }

    /**
     * Renders one BOM row.
     * @param {object} row BOM row.
     * @param {string[]} columnKeys Ordered column keys.
     * @param {string} selectedComponentKey Selected component key.
     * @param {{ get: (row: object) => string | undefined } | null} searchIndex Search text by row.
     * @param {boolean} searchable Whether the search field finds the row.
     * @returns {string}
     */
    static #row(
        row,
        columnKeys,
        selectedComponentKey,
        searchIndex,
        searchable
    ) {
        const cellMarkup = columnKeys
            .map((columnKey) =>
                EcadLocalizedBomRenderer.#cell(
                    row,
                    columnKey,
                    selectedComponentKey
                )
            )
            .join('')
        const searchAttribute = searchable
            ? ' data-bom-search="' +
              EcadLocalizedBomRenderer.#escape(
                  EcadLocalizedBomRenderer.#searchText(
                      row,
                      columnKeys,
                      searchIndex
                  )
              ) +
              '"'
            : ''
        const attributes = searchAttribute + EcadBomRowAttributes.render(row)
        if (!EcadLocalizedBomRenderer.#isSelected(row, selectedComponentKey)) {
            return '<tr' + attributes + '>' + cellMarkup + '</tr>'
        }

        return (
            '<tr class="bom-table__row--selected" data-bom-selected-component-key="' +
            EcadLocalizedBomRenderer.#escape(selectedComponentKey) +
            '"' +
            attributes +
            '>' +
            cellMarkup +
            '</tr>'
        )
    }

    /**
     * Resolves the lowercase text one row is searched by. Without a document
     * index the visible cells are the searchable parameters.
     * @param {object} row BOM row.
     * @param {string[]} columnKeys Ordered column keys.
     * @param {{ get: (row: object) => string | undefined } | null} searchIndex Search text by row.
     * @returns {string}
     */
    static #searchText(row, columnKeys, searchIndex) {
        const indexed =
            row && typeof row === 'object' ? searchIndex?.get(row) : ''
        if (indexed) return indexed

        const cellValues = (keys) =>
            keys.map((key) => EcadLocalizedBomRenderer.#cellValue(row, key))
        return EcadPartSearchMatcher.compose(
            cellValues(['designators', 'value']),
            cellValues(columnKeys)
        )
    }

    /**
     * Renders one BOM cell.
     * @param {object} row BOM row.
     * @param {string} columnKey BOM column key.
     * @param {string} selectedComponentKey Selected component key.
     * @returns {string}
     */
    static #cell(row, columnKey, selectedComponentKey) {
        if (columnKey === 'designators') {
            return (
                '<td>' +
                EcadLocalizedBomRenderer.#designators(
                    row,
                    selectedComponentKey
                ) +
                '</td>'
            )
        }
        return (
            '<td>' +
            EcadLocalizedBomRenderer.#escape(
                EcadLocalizedBomRenderer.#cellValue(row, columnKey)
            ) +
            '</td>'
        )
    }

    /**
     * Renders designators and emphasizes the selected component.
     * @param {object} row BOM row.
     * @param {string} selectedComponentKey Selected component key.
     * @returns {string}
     */
    static #designators(row, selectedComponentKey) {
        const designators = EcadLocalizedBomRenderer.#rowDesignators(row)
        if (!designators.length) {
            return EcadLocalizedBomRenderer.#escape(
                EcadLocalizedBomRenderer.#cellValue(row, 'designators')
            )
        }
        return designators
            .map((designator) =>
                designator === selectedComponentKey
                    ? '<mark class="bom-table__selected-designator">' +
                      EcadLocalizedBomRenderer.#escape(designator) +
                      '</mark>'
                    : EcadLocalizedBomRenderer.#escape(designator)
            )
            .join(', ')
    }

    /**
     * Returns whether one row contains the selected designator.
     * @param {object} row BOM row.
     * @param {string} selectedComponentKey Selected component key.
     * @returns {boolean}
     */
    static #isSelected(row, selectedComponentKey) {
        return Boolean(
            selectedComponentKey &&
            EcadLocalizedBomRenderer.#rowDesignators(row).includes(
                selectedComponentKey
            )
        )
    }

    /**
     * Resolves normalized row designators.
     * @param {object} row BOM row.
     * @returns {string[]}
     */
    static #rowDesignators(row) {
        return Array.isArray(row?.designators)
            ? row.designators.map((designator) => String(designator).trim())
            : []
    }

    /**
     * Reads one BOM cell value.
     * @param {object} row BOM row.
     * @param {string} columnKey BOM column key.
     * @returns {string}
     */
    static #cellValue(row, columnKey) {
        if (columnKey === 'designators') {
            return Array.isArray(row?.designators)
                ? row.designators.join(', ')
                : ''
        }
        if (columnKey === 'quantity') {
            return String(row?.quantity || row?.designators?.length || 0)
        }
        return String(row?.[columnKey] || '')
    }

    /**
     * Resolves source-format-compatible column order.
     * @param {boolean} isKiCad Whether KiCad column order is required.
     * @returns {string[]}
     */
    static #columnKeys(isKiCad) {
        return isKiCad
            ? ['designators', 'quantity', 'value', 'pattern', 'source']
            : ['designators', 'quantity', 'pattern', 'value', 'source']
    }

    /**
     * Translates one BOM key with an English fallback.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {string} key Message key.
     * @returns {string}
     */
    static #translate(translate, key) {
        const value = translate(key)
        return !value || value === key
            ? TRANSLATION_FALLBACKS[key] || key
            : value
    }

    /**
     * Escapes text for renderer-owned HTML.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #escape(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
