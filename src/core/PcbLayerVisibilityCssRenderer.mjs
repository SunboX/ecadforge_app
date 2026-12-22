/**
 * Renders the CSS that hides the drawings of hidden PCB layers.
 */
export class PcbLayerVisibilityCssRenderer {
    /**
     * Renders SVG-local rules for the layers to hide.
     * @param {{ aliases: string[], drillCarrierAliases?: string[], selectors: string[] }} hiddenLayerTargets Layer targets to hide.
     * @returns {string}
     */
    static render(hiddenLayerTargets) {
        const drillAliases = PcbLayerVisibilityCssRenderer.#uniqueNames(
            hiddenLayerTargets.drillCarrierAliases
        )
        const aliases = PcbLayerVisibilityCssRenderer.#uniqueNames(
            hiddenLayerTargets.aliases
        ).filter((alias) => !drillAliases.includes(alias))

        return [
            ...aliases.flatMap((alias) =>
                PcbLayerVisibilityCssRenderer.#aliasSelectors(alias)
            ),
            ...drillAliases.flatMap((alias) =>
                PcbLayerVisibilityCssRenderer.#drillCarrierSelectors(alias)
            ),
            ...PcbLayerVisibilityCssRenderer.#uniqueNames(
                hiddenLayerTargets.selectors
            )
        ]
            .map((selector) => '.pcb-svg ' + selector + ' { display: none; }')
            .join('')
    }

    /**
     * Returns the names that are not empty, each of them once.
     * @param {string[] | undefined} names Layer aliases or selectors.
     * @returns {string[]}
     */
    static #uniqueNames(names) {
        return [...new Set((names || []).map(String))].filter(Boolean)
    }

    /**
     * Builds exact SVG layer selectors for one layer alias.
     * @param {string} alias Layer alias.
     * @returns {string[]}
     */
    static #aliasSelectors(alias) {
        const escapedAlias = alias
            .replaceAll('\\', '\\\\')
            .replaceAll("'", "\\'")
        const selectors = [
            "[data-layer='" + escapedAlias + "']",
            "[data-layer-name='" + escapedAlias + "']",
            "[data-layer-key='" + escapedAlias + "']",
            "[data-layer-display-name='" + escapedAlias + "']",
            "[data-layer-view-key='" + escapedAlias + "']",
            "[data-layer-view-display-name='" + escapedAlias + "']",
            "[data-layer-id='" + escapedAlias + "']"
        ]

        if (/^-?\d+$/.test(alias.trim())) {
            selectors.push(
                "[data-layer-key='L" + escapedAlias + "']",
                "[data-layer-view-key='L" + escapedAlias + "']"
            )
        }

        return selectors
    }

    /**
     * Builds selectors that hide drill-carrier copper while keeping holes open.
     * @param {string} alias Layer alias.
     * @returns {string[]}
     */
    static #drillCarrierSelectors(alias) {
        return PcbLayerVisibilityCssRenderer.#aliasSelectors(alias).flatMap(
            (selector) => [
                selector + ':not(.pcb-via):not(.pcb-pad)',
                selector + '.pcb-via .pcb-via__pad',
                selector + '.pcb-pad .pcb-pad__ring'
            ]
        )
    }
}
