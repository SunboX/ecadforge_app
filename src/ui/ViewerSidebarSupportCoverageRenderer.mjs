import { UiText } from './UiText.mjs'

/**
 * Renders parsed element coverage metadata in the sidebar overview.
 */
export class ViewerSidebarSupportCoverageRenderer {
    /**
     * Renders support coverage markup.
     * @param {object | null | undefined} supportMatrix Support matrix metadata.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static render(supportMatrix, translate = null) {
        const t = UiText.createTranslator(translate)
        const totals = supportMatrix?.totals || null
        const rows = Array.isArray(supportMatrix?.rows)
            ? supportMatrix.rows
            : []
        if (!totals || !rows.length) return ''

        const gaps = ViewerSidebarSupportCoverageRenderer.#gapRows(rows)
        const variantGaps =
            ViewerSidebarSupportCoverageRenderer.#variantGapRows(
                supportMatrix?.variantRows
            )

        return (
            '<section class="viewer-sidebar__support-coverage">' +
            '<header><h4>' +
            ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                t('sidebar.coverageTitle')
            ) +
            '</h4><span>' +
            ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                UiText.format(t, 'sidebar.coveragePresent', {
                    count: totals.presentElementTypes || 0
                })
            ) +
            '</span><span>' +
            ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                UiText.format(t, 'sidebar.coverageRendered', {
                    count: totals.renderedElementTypes || 0
                })
            ) +
            '</span><span>' +
            ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                UiText.formatCount(
                    t,
                    totals.presentVariantValues || 0,
                    'sidebar.coverageVariantsOne',
                    'sidebar.coverageVariantsOther'
                )
            ) +
            '</span></header>' +
            ViewerSidebarSupportCoverageRenderer.#renderGapList(gaps, t) +
            ViewerSidebarSupportCoverageRenderer.#renderVariantGapList(
                variantGaps,
                t
            ) +
            '</section>'
        )
    }

    /**
     * Returns present rows that are preserved or only partially supported.
     * @param {object[]} rows Support matrix rows.
     * @returns {object[]}
     */
    static #gapRows(rows) {
        return rows
            .filter((row) => row?.present)
            .filter((row) =>
                Object.values(row.capabilities || {}).some((capability) =>
                    ['metadata', 'metadata-only', 'not-supported'].includes(
                        String(capability || '')
                    )
                )
            )
            .slice(0, 6)
    }

    /**
     * Returns present variant rows with partial or metadata support.
     * @param {object[] | undefined} rows Variant coverage rows.
     * @returns {object[]}
     */
    static #variantGapRows(rows) {
        return (Array.isArray(rows) ? rows : [])
            .filter((row) => row?.present)
            .filter(
                (row) =>
                    !['rendered', 'grouped'].includes(String(row.status || ''))
            )
            .slice(0, 6)
    }

    /**
     * Renders coverage gap rows.
     * @param {object[]} rows Gap rows.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderGapList(rows, translate) {
        if (!rows.length) {
            return (
                '<p class="viewer-sidebar__support-coverage-empty">' +
                ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                    translate('sidebar.coverageNoGaps')
                ) +
                '</p>'
            )
        }

        return (
            '<ul>' +
            rows
                .map(
                    (row) =>
                        '<li><strong>' +
                        ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                            row.type
                        ) +
                        '</strong><span>' +
                        ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                            ViewerSidebarSupportCoverageRenderer.#note(
                                row,
                                translate
                            )
                        ) +
                        '</span></li>'
                )
                .join('') +
            '</ul>'
        )
    }

    /**
     * Renders variant coverage gap rows.
     * @param {object[]} rows Gap rows.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderVariantGapList(rows, translate) {
        if (!rows.length) return ''
        return (
            '<ul class="viewer-sidebar__support-coverage-variants">' +
            rows
                .map(
                    (row) =>
                        '<li><strong>' +
                        ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                            String(row.type || '') +
                                '.' +
                                String(row.group || '')
                        ) +
                        '</strong><span>' +
                        ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                            String(row.value || '')
                        ) +
                        '</span><span>' +
                        ViewerSidebarSupportCoverageRenderer.#escapeHtml(
                            String(
                                row.note ||
                                    translate('sidebar.coveragePreserved')
                            )
                        ) +
                        '</span></li>'
                )
                .join('') +
            '</ul>'
        )
    }

    /**
     * Resolves one short support note. Notes and capabilities come from the
     * format toolkit and stay as they are; only the app's own fallback is
     * translated.
     * @param {object} row Support matrix row.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #note(row, translate) {
        if (Array.isArray(row?.notes) && row.notes.length) {
            return String(row.notes[0] || '')
        }
        const capabilities = Object.entries(row?.capabilities || {})
            .map(([key, value]) => key + ': ' + value)
            .join(', ')
        return capabilities || translate('sidebar.coveragePreserved')
    }

    /**
     * Escapes text for HTML.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('"', '&quot;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
    }
}
