import {
    PcbScene3dShellRenderer as Scene3dRenderer,
    PcbScene3dTextBinding
} from 'pcb-scene3d-viewer'
import { SvgPanelChromeStripper } from './SvgPanelChromeStripper.mjs'
import { UiText } from './UiText.mjs'
import { ViewportInteractionGateRenderer } from './ViewportInteractionGateRenderer.mjs'

/**
 * Adapts the shared 3D scene shell for the app's active viewer layout.
 */
export class AppViewScene3dShellRenderer {
    /**
     * Renders the active app 3D shell without the compact stats strip.
     * @param {any} documentModel Active document model.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @param {{ autoSearchMissingModels?: boolean, initialToggles?: Record<string, boolean> }} [options] Shell options.
     * @returns {string}
     */
    static render(documentModel, translate = null, options = {}) {
        const shell = AppViewScene3dShellRenderer.#removeStatsStrip(
            SvgPanelChromeStripper.stripMetadataHeader(
                Scene3dRenderer.render(documentModel, translate, {
                    initialToggles: options.initialToggles
                })
            )
        )

        return AppViewScene3dShellRenderer.#insertModelSearchToggle(
            AppViewScene3dShellRenderer.#insertInteractionGate(
                AppViewScene3dShellRenderer.#insertControlsToggle(
                    shell,
                    translate
                ),
                translate
            ),
            translate,
            options
        )
    }

    /**
     * Adds the two buttons that hide and show the 3D sidebar to the end of the
     * toolbar. The stylesheet shows the one that fits.
     * @param {string} markup Rendered 3D shell markup.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static #insertControlsToggle(markup, translate) {
        const t = UiText.createTranslator(translate)
        const buttons =
            AppViewScene3dShellRenderer.#renderControlsButton(
                'hide',
                'scene3d.hideControls',
                '<path d="M7 12h5" /><path d="m10 9 3 3-3 3" />',
                t
            ) +
            AppViewScene3dShellRenderer.#renderControlsButton(
                'show',
                'scene3d.showControls',
                '<path d="M12 12H7" /><path d="m9 9-3 3 3 3" />',
                t
            )

        return String(markup).replace(
            /(<\/div><div\b[^>]*class="[^"]*\bscene-3d__stage\b)/u,
            (stageStart) => buttons + stageStart
        )
    }

    /**
     * Renders one button for the 3D sidebar.
     * @param {'hide' | 'show'} action Action of the button.
     * @param {string} key Translation key of its name.
     * @param {string} arrow Arrow beside the sidebar edge of the icon.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderControlsButton(action, key, arrow, translate) {
        const label = AppViewScene3dShellRenderer.#escapeHtml(translate(key))

        return (
            '<button class="scene-3d__controls-toggle" type="button" data-scene-3d-controls-action="' +
            action +
            '" title="' +
            label +
            '" aria-label="' +
            label +
            '"' +
            PcbScene3dTextBinding.attribute({ title: key, 'aria-label': key }) +
            '><svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
            '<rect x="4" y="5" width="16" height="14" rx="2" />' +
            '<path d="M15 5v14" />' +
            arrow +
            '</svg></button>'
        )
    }

    /**
     * Adds the reusable interaction gate inside the 3D viewport.
     * @param {string} markup Rendered 3D shell markup.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static #insertInteractionGate(markup, translate) {
        const t = typeof translate === 'function' ? translate : (key) => key
        const gate = ViewportInteractionGateRenderer.render(
            t('viewport.interactWithView'),
            PcbScene3dTextBinding.attribute({
                title: 'viewport.interactWithView',
                'aria-label': 'viewport.interactWithView'
            })
        )

        return String(markup).replace(
            /(<\/div><aside\b[^>]*class="[^"]*\bscene-3d__controls\b)/u,
            gate + '$1'
        )
    }

    /**
     * Removes the package stats strip once those values are available in the
     * persistent sidebar info panel.
     * @param {string} markup Rendered 3D shell markup.
     * @returns {string}
     */
    static #removeStatsStrip(markup) {
        const statsStart = String(markup).indexOf(
            '<dl class="scene-3d__stats">'
        )
        if (statsStart < 0) {
            return markup
        }

        const statsEnd = String(markup).indexOf('</dl>', statsStart)
        if (statsEnd < 0) {
            return markup
        }

        return (
            String(markup).slice(0, statsStart) +
            String(markup).slice(statsEnd + '</dl>'.length)
        )
    }

    /**
     * Inserts the app-owned missing model search checkbox into the 3D controls.
     * @param {string} markup Rendered 3D shell markup.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @param {{ autoSearchMissingModels?: boolean }} options Shell options.
     * @returns {string}
     */
    static #insertModelSearchToggle(markup, translate, options) {
        const selectionMatch = String(markup).match(
            /<section\b[^>]*class="[^"]*\bscene-3d__selection\b[^"]*"[^>]*>/u
        )
        if (!selectionMatch || selectionMatch.index === undefined) {
            return markup
        }

        const t = typeof translate === 'function' ? translate : (key) => key
        const checked = options.autoSearchMissingModels ? ' checked' : ''
        const toggle =
            '<label class="scene-3d__toggle scene-3d__toggle--model-search" title="' +
            AppViewScene3dShellRenderer.#escapeHtml(
                t('scene3d.modelSearchHint')
            ) +
            '"' +
            PcbScene3dTextBinding.attribute({
                text: 'scene3d.autoSearchModels',
                title: 'scene3d.modelSearchHint'
            }) +
            '><input type="checkbox"' +
            checked +
            ' data-scene-3d-model-search />' +
            AppViewScene3dShellRenderer.#escapeHtml(
                t('scene3d.autoSearchModels')
            ) +
            '</label>'

        return (
            String(markup).slice(0, selectionMatch.index) +
            toggle +
            String(markup).slice(selectionMatch.index)
        )
    }

    /**
     * Escapes text for HTML attributes and body text.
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
