import { PcbDiagnosticFocusModel } from 'circuitjson-toolkit/extensions'
import { SvgFadeCss } from '../core/SvgFadeCss.mjs'

/**
 * Injects persistent PCB diagnostic focus and related-primitive preview styles.
 */
export class PcbDiagnosticFocusRenderer {
    /**
     * Injects focus preview styling for one diagnostic id.
     * @param {string} markup SVG markup.
     * @param {object} documentModel Parsed document model.
     * @param {string} diagnosticId Focused diagnostic id.
     * @param {{ context?: object | null, model?: object | null } | null} [interaction] Prepared interaction data.
     * @returns {string}
     */
    static inject(markup, documentModel, diagnosticId, interaction = null) {
        const style = PcbDiagnosticFocusRenderer.style(
            documentModel,
            diagnosticId,
            interaction
        )
        if (!style) return markup

        return String(markup).replace(
            /(<svg\b[^>]*>)/,
            (tag) =>
                tag +
                '<style class="' +
                style.name +
                '" data-pcb-diagnostic-related-preview="true">' +
                PcbDiagnosticFocusRenderer.#escapeHtml(style.rules) +
                '</style>'
        )
    }

    /**
     * Creates the focus preview style for one diagnostic id.
     * @param {object} documentModel Parsed document model.
     * @param {string} diagnosticId Focused diagnostic id.
     * @param {{ context?: object | null, model?: object | null } | null} [interaction] Prepared interaction data.
     * @returns {{ name: string, rules: string, attributes: { [name: string]: string } } | null}
     */
    static style(documentModel, diagnosticId, interaction = null) {
        const id = String(diagnosticId || '').trim()
        if (!id) return null

        const focusModel = interaction?.model
            ? PcbDiagnosticFocusModel.buildPrepared(
                  interaction.context || documentModel,
                  interaction.model
              )
            : PcbDiagnosticFocusModel.build(documentModel)
        const focus = focusModel.get(id)
        if (!focus) return null

        const markerSelector =
            ".pcb-svg [data-pcb-diagnostic-id='" +
            PcbDiagnosticFocusRenderer.#escapeCssString(id) +
            "']"
        const relatedSelectors = (focus.relatedPrimitiveIds || [])
            .map((primitiveId) =>
                PcbDiagnosticFocusRenderer.#primitiveSelector(primitiveId)
            )
            .filter(Boolean)
        const rules =
            markerSelector +
            ' { ' +
            SvgFadeCss.OPAQUE +
            ' filter: drop-shadow(0 0 1.6px rgba(239, 68, 68, 0.78)) drop-shadow(0 0 4px rgba(239, 68, 68, 0.36)); }' +
            (relatedSelectors.length
                ? relatedSelectors.join(',') +
                  ' { ' +
                  SvgFadeCss.OPAQUE +
                  ' filter: drop-shadow(0 0 1.4px rgba(27, 191, 227, 0.72)); }'
                : '')

        return {
            name: 'pcb-diagnostic-related-preview',
            attributes: { 'data-pcb-diagnostic-related-preview': 'true' },
            rules
        }
    }

    /**
     * Builds a selector for one related primitive id.
     * @param {string} primitiveId Related primitive id.
     * @returns {string}
     */
    static #primitiveSelector(primitiveId) {
        const id = String(primitiveId || '').trim()
        if (!id) return ''
        return (
            ".pcb-svg [data-pcb-primitive-id='" +
            PcbDiagnosticFocusRenderer.#escapeCssString(id) +
            "']"
        )
    }

    /**
     * Escapes a CSS single-quoted string value.
     * @param {string} value Raw value.
     * @returns {string}
     */
    static #escapeCssString(value) {
        return String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'")
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
