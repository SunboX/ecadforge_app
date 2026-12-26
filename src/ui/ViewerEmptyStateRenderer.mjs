import { UiIcon } from '../UiIcon.mjs'
import { UiText } from './UiText.mjs'

/**
 * Renders the landing-state prompt shown inside the inactive viewer panel.
 */
export class ViewerEmptyStateRenderer {
    /**
     * Renders the empty viewer markup.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static render(translate = null) {
        const t = UiText.createTranslator(translate)
        return `
            <section class="viewer-empty">
                <figure class="viewer-empty__mark" aria-hidden="true">
                    <span class="viewer-empty__spark viewer-empty__spark--teal"></span>
                    <span class="viewer-empty__spark viewer-empty__spark--orange"></span>
                    <span class="viewer-empty__spark viewer-empty__spark--blue"></span>
                    <span class="viewer-empty__screen">
                        ${UiIcon.render('circuit-resistor', 'icon viewer-empty__trace', 36)}
                    </span>
                    <span class="viewer-empty__plus" aria-hidden="true">
                        ${UiIcon.render('plus')}
                    </span>
                </figure>
                <h3>${ViewerEmptyStateRenderer.#escapeHtml(t('empty.title'))}</h3>
                <p>
                    ${ViewerEmptyStateRenderer.#escapeHtml(t('empty.copy'))}
                </p>
                <div class="viewer-empty__actions">
                    <button
                        type="button"
                        class="file-pill file-pill--kicad"
                        data-demo-id="kicad"
                    >
                        ${UiIcon.render('pcb', 'icon icon--sample-kicad')}
                        ${ViewerEmptyStateRenderer.#escapeHtml(t('action.tryKicad'))}
                    </button>
                    <button
                        type="button"
                        class="file-pill file-pill--altium"
                        data-demo-id="altium"
                    >
                        ${UiIcon.render('cpu', 'icon icon--sample-altium')}
                        ${ViewerEmptyStateRenderer.#escapeHtml(t('action.tryAltium'))}
                    </button>
                    <label
                        class="file-pill file-pill--ghost"
                        for="fileInput"
                        data-local-open
                    >
                        ${UiIcon.render('file')}
                        ${ViewerEmptyStateRenderer.#escapeHtml(t('app.open'))}
                    </label>
                </div>
            </section>
        `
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
