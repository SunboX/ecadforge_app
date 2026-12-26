import { UiIcon } from '../UiIcon.mjs'

/**
 * Renders a reusable pointer shield for scroll-sensitive viewports.
 */
export class ViewportInteractionGateRenderer {
    /**
     * Renders an interaction gate overlay.
     * @param {string} label Accessible button label.
     * @param {string} [attributes] Rendered attributes for the button, with a leading space.
     * @returns {string}
     */
    static render(label, attributes = '') {
        const safeLabel = ViewportInteractionGateRenderer.#escapeHtml(label)

        return (
            '<div class="viewport-interaction-gate" hidden data-viewport-interaction-gate="locked">' +
            '<button class="viewport-interaction-gate__button" type="button" data-viewport-interaction-unlock="true" aria-label="' +
            safeLabel +
            '" title="' +
            safeLabel +
            '"' +
            attributes +
            '>' +
            UiIcon.render('hand-click') +
            '</button></div>'
        )
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw value.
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
