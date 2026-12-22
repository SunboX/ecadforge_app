import { PcbComponentSelectionModel } from '../core/PcbComponentSelectionModel.mjs'
import { EcadPartSearchMatcher } from '../core/ecad/EcadPartSearchMatcher.mjs'
import { EcadRendererService } from '../core/ecad/EcadRendererService.mjs'
import { AppViewBomTableState } from './AppViewBomTableState.mjs'
import { AppViewPcbComponentScroller } from './AppViewPcbComponentScroller.mjs'

/**
 * Renders the BOM tab panel, filters and sorts its rows, and keeps selected
 * rows visible.
 */
export class AppViewBomPanelRenderer {
    /**
     * Panel state by viewer content node. The content node outlives every
     * BOM render, so the state survives re-renders without the app view
     * having to hold it.
     * @type {WeakMap<object, { tableState: AppViewBomTableState, snapshot: any, translate: ((key: string) => string) | null }>}
     */
    static #panels = new WeakMap()

    /**
     * Renders the BOM panel content.
     * @param {HTMLElement | null} contentNode Viewer content node.
     * @param {{ activeDocumentId?: string, documentModel?: object, selectedPcbComponents?: { [documentId: string]: string } }} snapshot App state snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {void}
     */
    static render(contentNode, snapshot, translate) {
        if (!contentNode) return

        const panel = AppViewBomPanelRenderer.#panel(contentNode)
        panel.snapshot = snapshot
        panel.translate = translate
        AppViewBomPanelRenderer.#renderPanel(contentNode, panel)
        AppViewPcbComponentScroller.scrollSelectedBomRowIntoView(
            contentNode,
            snapshot
        )
    }

    /**
     * Applies a search query to the rendered BOM rows.
     * @param {HTMLElement | null} contentNode Viewer content node.
     * @param {unknown} rawQuery Search query.
     * @returns {void}
     */
    static applyFilter(contentNode, rawQuery) {
        const terms = EcadPartSearchMatcher.terms(rawQuery)
        const rows = [
            ...(contentNode?.querySelectorAll?.('[data-bom-search]') || [])
        ]
        const visible = EcadPartSearchMatcher.select(
            rows.map((row) => row.getAttribute?.('data-bom-search')),
            rawQuery
        )
        rows.forEach((row, index) =>
            row.toggleAttribute?.('hidden', !visible[index])
        )
        const visibleRows = visible.filter(Boolean).length

        const countNode = contentNode?.querySelector?.('[data-bom-count]')
        if (countNode) {
            const total = countNode.getAttribute?.('data-bom-total') || ''
            countNode.textContent = terms.length
                ? visibleRows + ' / ' + total
                : total
        }
        contentNode
            ?.querySelector?.('[data-bom-no-matches]')
            ?.toggleAttribute?.('hidden', !terms.length || visibleRows > 0)
    }

    /**
     * Returns the panel state of one content node and binds its listeners
     * the first time the node shows a BOM.
     * @param {HTMLElement} contentNode Viewer content node.
     * @returns {{ tableState: AppViewBomTableState, snapshot: any, translate: ((key: string) => string) | null }}
     */
    static #panel(contentNode) {
        const existing = AppViewBomPanelRenderer.#panels.get(contentNode)
        if (existing) return existing

        const panel = {
            tableState: new AppViewBomTableState(),
            snapshot: null,
            translate: null
        }
        AppViewBomPanelRenderer.#panels.set(contentNode, panel)
        contentNode.addEventListener?.('input', (event) =>
            AppViewBomPanelRenderer.#handleInput(contentNode, panel, event)
        )
        contentNode.addEventListener?.('click', (event) =>
            AppViewBomPanelRenderer.#handleClick(contentNode, panel, event)
        )
        return panel
    }

    /**
     * Writes the BOM markup for the remembered snapshot and restores the
     * search query of the active document.
     * @param {HTMLElement} contentNode Viewer content node.
     * @param {{ tableState: AppViewBomTableState, snapshot: any, translate: ((key: string) => string) | null }} panel Panel state.
     * @returns {void}
     */
    static #renderPanel(contentNode, panel) {
        const snapshot = panel.snapshot
        const documentId = AppViewBomPanelRenderer.#documentId(snapshot)
        const focus = AppViewBomPanelRenderer.#captureFilterFocus(contentNode)
        const bomMarkup = EcadRendererService.renderBom(
            snapshot?.documentModel,
            {
                // Parts lists name components by their reference.
                selectedComponentKey:
                    PcbComponentSelectionModel.resolveReference(
                        snapshot?.documentModel,
                        snapshot?.selectedPcbComponents?.[documentId]
                    ),
                sort: panel.tableState.sort(documentId),
                translate: panel.translate
            }
        )
        contentNode.innerHTML =
            AppViewBomPanelRenderer.#wrapBomMarkup(bomMarkup)

        const query = panel.tableState.query(documentId)
        const input = contentNode.querySelector?.('[data-bom-filter]')
        if (input && typeof input.value === 'string') {
            input.value = query
            AppViewBomPanelRenderer.#restoreFilterFocus(input, focus)
        }
        AppViewBomPanelRenderer.applyFilter(contentNode, query)
    }

    /**
     * Filters the rows while the user types into the search field.
     * @param {HTMLElement} contentNode Viewer content node.
     * @param {{ tableState: AppViewBomTableState, snapshot: any }} panel Panel state.
     * @param {{ target?: unknown }} event Input event.
     * @returns {void}
     */
    static #handleInput(contentNode, panel, event) {
        const input = AppViewBomPanelRenderer.#closest(
            event?.target,
            '[data-bom-filter]'
        )
        if (!input || typeof input.value !== 'string') return

        panel.tableState.setQuery(
            AppViewBomPanelRenderer.#documentId(panel.snapshot),
            input.value
        )
        AppViewBomPanelRenderer.applyFilter(contentNode, input.value)
    }

    /**
     * Sorts the table when the user clicks a column header.
     * @param {HTMLElement} contentNode Viewer content node.
     * @param {{ tableState: AppViewBomTableState, snapshot: any, translate: ((key: string) => string) | null }} panel Panel state.
     * @param {{ target?: unknown }} event Click event.
     * @returns {void}
     */
    static #handleClick(contentNode, panel, event) {
        const button = AppViewBomPanelRenderer.#closest(
            event?.target,
            '[data-bom-sort]'
        )
        const column = button?.getAttribute?.('data-bom-sort') || ''
        if (!column || !panel.snapshot) return

        panel.tableState.toggleSort(
            AppViewBomPanelRenderer.#documentId(panel.snapshot),
            column
        )
        AppViewBomPanelRenderer.#renderPanel(contentNode, panel)
        // The clicked button was replaced, so keyboard focus moves to its
        // successor instead of dropping back to the document.
        contentNode
            .querySelector?.('[data-bom-sort="' + column + '"]')
            ?.focus?.()
    }

    /**
     * Remembers the caret of the search field when it has keyboard focus.
     * @param {HTMLElement} contentNode Viewer content node.
     * @returns {{ start: number | null, end: number | null } | null}
     */
    static #captureFilterFocus(contentNode) {
        const input = contentNode.querySelector?.('[data-bom-filter]')
        if (!input || contentNode.ownerDocument?.activeElement !== input) {
            return null
        }
        return {
            start: input.selectionStart ?? null,
            end: input.selectionEnd ?? null
        }
    }

    /**
     * Returns keyboard focus and caret to a re-rendered search field.
     * @param {any} input Search field.
     * @param {{ start: number | null, end: number | null } | null} focus Remembered caret.
     * @returns {void}
     */
    static #restoreFilterFocus(input, focus) {
        if (!focus) return

        input.focus?.()
        if (focus.start !== null && focus.end !== null) {
            input.setSelectionRange?.(focus.start, focus.end)
        }
    }

    /**
     * Resolves the active document id of one snapshot.
     * @param {{ activeDocumentId?: string } | null | undefined} snapshot App state snapshot.
     * @returns {string}
     */
    static #documentId(snapshot) {
        return String(snapshot?.activeDocumentId || '')
    }

    /**
     * Resolves the closest matching element when available.
     * @param {unknown} target Event target.
     * @param {string} selector CSS selector.
     * @returns {any}
     */
    static #closest(target, selector) {
        return target &&
            typeof target === 'object' &&
            typeof target.closest === 'function'
            ? target.closest(selector)
            : null
    }

    /**
     * Ensures toolkit BOM tables have the expected app panel wrapper.
     * @param {string} bomMarkup Renderer BOM markup.
     * @returns {string}
     */
    static #wrapBomMarkup(bomMarkup) {
        return bomMarkup.includes('class="bom-panel"')
            ? bomMarkup
            : '<div class="bom-panel">' + bomMarkup + '</div>'
    }
}
