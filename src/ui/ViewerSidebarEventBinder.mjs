import { DrawingSheetPreference } from '../core/DrawingSheetPreference.mjs'
import { EcadPartSearchMatcher } from '../core/ecad/EcadPartSearchMatcher.mjs'
import { PcbObjectOpacityPreviewScheduler } from './PcbObjectOpacityPreviewScheduler.mjs'

/**
 * Owns delegated sidebar interactions for AppView.
 */
export class ViewerSidebarEventBinder {
    static #objectOpacityPreviewScheduler =
        new PcbObjectOpacityPreviewScheduler()

    /**
     * Binds document row selection.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(documentId: string, path?: string[]) => void} callback Selection callback.
     * @returns {void}
     */
    static bindDocumentSelection(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-document-id]',
            (button) => {
                const id = button.getAttribute('data-document-id') || ''
                const encoded = button.getAttribute('data-sheet-path')
                if (!encoded) return callback(id)
                let path
                try {
                    path = JSON.parse(encoded)
                } catch {
                    return callback(id)
                }
                if (
                    Array.isArray(path) &&
                    path.every((item) => typeof item === 'string')
                ) {
                    callback(id, path)
                } else callback(id)
            }
        )
    }

    /**
     * @param {HTMLElement | null} mount Project panel host.
     * @param {(button: HTMLButtonElement) => void} callback Toggle a branch without switching documents.
     */
    static bindSheetToggle(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-sheet-toggle]',
            callback
        )
    }

    /**
     * Binds sidebar tab selection.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(tabName: string) => void} callback Selection callback.
     * @returns {void}
     */
    static bindSidebarTabSelection(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-sidebar-tab]',
            (button) =>
                callback(button.getAttribute('data-sidebar-tab') || 'info')
        )
    }

    /**
     * Listens on the rail so switching panels keeps the preference binding.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(mode: 'auto' | 'source' | 'empty') => void} callback Preference callback.
     * @returns {void}
     */
    static bindDrawingSheetChange(mount, callback) {
        mount?.addEventListener('change', (event) => {
            const select = ViewerSidebarEventBinder.#closest(
                event.target,
                'select[data-drawing-sheet]'
            )
            if (select && DrawingSheetPreference.modes.includes(select.value)) {
                callback(select.value)
            }
        })
    }

    /**
     * A file selection, explicit load button or reset is the only trigger.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(choice: { file: File } | { url: string } | { reset: true }) => void} callback Apply a project template choice.
     * @returns {void}
     */
    static bindWorksheetChange(mount, callback) {
        mount?.addEventListener('change', (event) => {
            const input = ViewerSidebarEventBinder.#closest(
                event.target,
                'input[data-worksheet-file]'
            )
            const file = input?.files?.[0]
            if (!file) return

            // Reopening the same local file after editing must fire change.
            input.value = ''
            callback({ file })
        })
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-worksheet-open]',
            () => mount.querySelector('[data-worksheet-file]')?.click()
        )
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-worksheet-load]',
            () => {
                const input = mount.querySelector('[data-worksheet-url]')
                if (input?.reportValidity()) {
                    callback({ url: input.value.trim() })
                }
            }
        )
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-worksheet-reset]',
            () => callback({ reset: true })
        )
    }

    /**
     * Binds sidebar collapse and restore controls.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(collapsed: boolean) => void} callback Collapse callback.
     * @returns {void}
     */
    static bindSidebarCollapseToggle(mount, callback) {
        mount?.addEventListener('click', (event) => {
            const collapseButton = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-sidebar-collapse]'
            )
            const expandButton = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-sidebar-expand]'
            )
            const button = collapseButton || expandButton
            if (!button || typeof button.getAttribute !== 'function') return

            event.preventDefault?.()
            callback(Boolean(collapseButton))
        })
    }

    /**
     * Binds PCB layer visibility changes.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { action?: string, documentId: string, layerKey: string, layerKeys?: string[], visible: boolean, source?: string }) => void} callback Visibility callback.
     * @returns {void}
     */
    static bindPcbLayerVisibilityChange(mount, callback) {
        mount?.addEventListener('click', (event) => {
            const button =
                ViewerSidebarEventBinder.#closest(
                    event.target,
                    '[data-pcb-layer-action]'
                ) ||
                ViewerSidebarEventBinder.#closest(
                    event.target,
                    '[data-pcb-layer-key]'
                )
            if (!button || typeof button.getAttribute !== 'function') return

            event.preventDefault?.()
            event.stopPropagation?.()
            callback(
                ViewerSidebarEventBinder.#layerVisibilityChangeFromButton(
                    button
                )
            )
        })
        mount?.addEventListener('pcb-layer-visibility-change', (event) => {
            if (!event?.detail || typeof event.detail !== 'object') return

            callback({
                documentId: String(event.detail.documentId || ''),
                layerKey: String(event.detail.layerKey || ''),
                visible: event.detail.visible !== false,
                source: String(event.detail.source || '')
            })
        })
    }

    /**
     * Binds PCB object opacity changes.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, objectKey: string, opacity: number, preview?: boolean }) => void} callback Opacity callback.
     * @param {{ preview?: Function, end?: Function } | null} [previewScheduler] Live preview scheduler.
     * @returns {void}
     */
    static bindPcbObjectOpacityChange(
        mount,
        callback,
        previewScheduler = ViewerSidebarEventBinder
            .#objectOpacityPreviewScheduler
    ) {
        const handleOpacityEvent = (event) => {
            const input = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-pcb-object-opacity-key]'
            )
            if (!input || typeof input.getAttribute !== 'function') return

            const objectKey =
                input.getAttribute('data-pcb-object-opacity-key') || ''
            const opacity = Number(input.value || 100)
            if (event.type === 'input') {
                previewScheduler?.preview?.(mount, input, objectKey, opacity)
            } else {
                previewScheduler?.end?.(mount)
            }

            callback({
                documentId: input.getAttribute('data-document-id') || '',
                objectKey,
                opacity,
                ...(event.type === 'input' ? { preview: true } : {})
            })
        }

        mount?.addEventListener('input', handleOpacityEvent)
        mount?.addEventListener('change', handleOpacityEvent)
    }

    /**
     * Binds PCB object visibility changes from rendered view controls.
     * @param {HTMLElement | null} mount Sidebar or content mount node.
     * @param {(change: { documentId: string, objectKey: string, visible: boolean, source?: string }) => void} callback Visibility callback.
     * @returns {void}
     */
    static bindPcbObjectVisibilityChange(mount, callback) {
        mount?.addEventListener('pcb-object-visibility-change', (event) => {
            if (!event?.detail || typeof event.detail !== 'object') return

            callback({
                documentId: String(event.detail.documentId || ''),
                objectKey: String(event.detail.objectKey || ''),
                visible: event.detail.visible !== false,
                source: String(event.detail.source || '')
            })
        })
    }

    /**
     * Binds PCB component selections.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, componentKey: string }) => void} callback Selection callback.
     * @returns {void}
     */
    static bindPcbComponentSelectionChange(mount, callback) {
        mount?.addEventListener('click', (event) => {
            if (
                ViewerSidebarEventBinder.#closest(
                    event.target,
                    '[data-selected-part-export-format]'
                )
            ) {
                return
            }

            const button = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-pcb-component-key]'
            )
            if (!button || typeof button.getAttribute !== 'function') return

            event.preventDefault?.()
            callback({
                documentId: button.getAttribute('data-document-id') || '',
                componentKey:
                    button.getAttribute('data-pcb-component-key') || ''
            })
        })
    }

    /**
     * Binds PCB and schematic net selections.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, netName: string }) => void} callback Selection callback.
     * @returns {void}
     */
    static bindPcbNetSelectionChange(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-pcb-net-key]',
            (button) =>
                callback({
                    documentId: button.getAttribute('data-document-id') || '',
                    netName: button.getAttribute('data-pcb-net-key') || ''
                })
        )
    }

    /**
     * Binds selected-part export button clicks.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, componentKey: string, format: string }) => void} callback Export callback.
     * @returns {void}
     */
    static bindSelectedPartExport(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-selected-part-export-format]',
            (button) =>
                callback({
                    documentId: button.getAttribute('data-document-id') || '',
                    componentKey:
                        button.getAttribute('data-pcb-component-key') || '',
                    format:
                        button.getAttribute(
                            'data-selected-part-export-format'
                        ) || ''
                })
        )
    }

    /**
     * Binds Gerber composite and source-file render selections. With the Ctrl
     * or Cmd key, a click adds or removes a file.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, renderMode: string, layerId: string, keepsOthers: boolean }) => void} callback Selection callback.
     * @returns {void}
     */
    static bindGerberRenderSelection(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-gerber-render-mode]',
            (button, event) =>
                callback({
                    documentId:
                        button.getAttribute('data-gerber-document-id') || '',
                    renderMode:
                        button.getAttribute('data-gerber-render-mode') ||
                        'composite',
                    layerId: button.getAttribute('data-gerber-layer-id') || '',
                    keepsOthers: Boolean(event.ctrlKey || event.metaKey)
                })
        )
    }

    /**
     * Binds full-model ZIP export button clicks.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {() => void} callback Export callback.
     * @returns {void}
     */
    static bindScene3dModelZipExport(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-scene-3d-export="models-zip"]',
            () => callback()
        )
    }

    /**
     * Binds whole-PCB assembly export button clicks.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, format: string }) => void | Promise<void>} callback Export callback.
     * @returns {void}
     */
    static bindPcbAssemblyExport(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-pcb-assembly-export-format]',
            (button) =>
                callback({
                    documentId: button.getAttribute('data-document-id') || '',
                    format:
                        button.getAttribute(
                            'data-pcb-assembly-export-format'
                        ) || 'step'
                })
        )
    }

    /**
     * Binds component detail/name copy actions.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {{ writeText?: (value: string) => Promise<void> | void } | ((value: string) => Promise<void> | void) | null} [clipboardWriter] Clipboard writer override.
     * @returns {void}
     */
    static bindComponentDetailCopy(mount, clipboardWriter = null) {
        mount?.addEventListener('click', (event) => {
            const button = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-component-detail-copy]'
            )
            if (!button || typeof button.getAttribute !== 'function') return

            event.preventDefault?.()
            event.stopPropagation?.()
            event.stopImmediatePropagation?.()

            const text = button.getAttribute('data-component-copy-text') || ''
            if (!text) return
            ViewerSidebarEventBinder.#writeClipboardText(
                text,
                clipboardWriter,
                mount
            )
        })
    }

    /**
     * Binds PCB layer preset selection.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {(change: { documentId: string, preset: string }) => void} callback Preset callback.
     * @returns {void}
     */
    static bindPcbLayerPresetSelection(mount, callback) {
        ViewerSidebarEventBinder.#bindAttribute(
            mount,
            '[data-pcb-layer-preset]',
            (button) =>
                callback({
                    documentId: button.getAttribute('data-document-id') || '',
                    preset:
                        button.getAttribute('data-pcb-layer-preset') || 'all'
                })
        )
    }

    /**
     * Binds client-side component filtering.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {((query: string) => void) | null} [callback] Query callback.
     * @returns {void}
     */
    static bindComponentFilter(mount, callback = null) {
        mount?.addEventListener('input', (event) => {
            const input = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-component-filter]'
            )
            if (!input || typeof input.value !== 'string') return

            callback?.(input.value)
            ViewerSidebarEventBinder.applyComponentFilter(mount, input.value)
        })
    }

    /**
     * Applies the current component search query to rendered rows.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {string} rawQuery Search query.
     * @returns {void}
     */
    static applyComponentFilter(mount, rawQuery) {
        ViewerSidebarEventBinder.#applyComponentFilter(mount, rawQuery)
    }

    /**
     * Binds client-side layer filtering.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @returns {void}
     */
    static bindLayerFilter(mount) {
        mount?.addEventListener('input', (event) => {
            const input = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-layer-filter]'
            )
            if (!input || typeof input.value !== 'string') return

            ViewerSidebarEventBinder.#applyLayerFilter(mount, input.value)
        })
    }

    /**
     * Binds client-side net filtering.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @returns {void}
     */
    static bindNetFilter(mount) {
        mount?.addEventListener('input', (event) => {
            const input = ViewerSidebarEventBinder.#closest(
                event.target,
                '[data-net-filter]'
            )
            if (!input || typeof input.value !== 'string') return

            ViewerSidebarEventBinder.#applyNetFilter(mount, input.value)
        })
    }

    /**
     * Writes text through the browser clipboard API when available.
     * @param {string} text Clipboard text.
     * @param {{ writeText?: (value: string) => Promise<void> | void } | ((value: string) => Promise<void> | void) | null} clipboardWriter Clipboard writer override.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @returns {void}
     */
    static #writeClipboardText(text, clipboardWriter, mount) {
        const writer =
            clipboardWriter ||
            ViewerSidebarEventBinder.#resolveClipboardWriter()
        try {
            if (!writer) {
                ViewerSidebarEventBinder.#copyTextWithSelection(text, mount)
                return
            }

            const result =
                typeof writer === 'function'
                    ? writer(text)
                    : writer?.writeText?.(text)
            result?.catch?.(() =>
                ViewerSidebarEventBinder.#copyTextWithSelection(text, mount)
            )
        } catch (_error) {
            ViewerSidebarEventBinder.#copyTextWithSelection(text, mount)
        }
    }

    /**
     * Resolves the browser clipboard writer.
     * @returns {{ writeText?: (value: string) => Promise<void> | void } | null}
     */
    static #resolveClipboardWriter() {
        const clipboard =
            typeof navigator !== 'undefined' ? navigator.clipboard : null
        return clipboard && typeof clipboard.writeText === 'function'
            ? clipboard
            : null
    }

    /**
     * Copies text using a temporary off-screen textarea fallback.
     * @param {string} text Clipboard text.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @returns {void}
     */
    static #copyTextWithSelection(text, mount) {
        const documentRef = mount?.ownerDocument
        if (
            !documentRef?.body ||
            typeof documentRef.createElement !== 'function' ||
            typeof documentRef.execCommand !== 'function'
        ) {
            return
        }

        const textarea = documentRef.createElement('textarea')
        textarea.value = text
        textarea.setAttribute?.('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.top = '-9999px'
        textarea.style.left = '-9999px'

        try {
            documentRef.body.appendChild(textarea)
            textarea.select?.()
            documentRef.execCommand('copy')
        } catch (_error) {
        } finally {
            documentRef.body.removeChild?.(textarea)
        }
    }

    /**
     * Binds one delegated button-like selector.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {string} selector Delegated selector.
     * @param {(button: any, event: any) => void} callback Button callback.
     * @returns {void}
     */
    static #bindAttribute(mount, selector, callback) {
        mount?.addEventListener('click', (event) => {
            const button = ViewerSidebarEventBinder.#closest(
                event.target,
                selector
            )
            if (!button || typeof button.getAttribute !== 'function') return

            event.preventDefault?.()
            callback(button, event)
        })
    }

    /**
     * Builds a layer visibility event payload from a clicked control.
     * @param {any} button Button-like element.
     * @returns {{ action: string, documentId: string, layerKey: string, layerKeys: string[], visible: boolean }}
     */
    static #layerVisibilityChangeFromButton(button) {
        const action = button.getAttribute('data-pcb-layer-action') || 'toggle'
        const parsedKeys =
            ViewerSidebarEventBinder.#parseLayerKeysAttribute(button)
        const layerKey =
            button.getAttribute('data-pcb-layer-key') || parsedKeys[0] || ''
        const layerKeys = parsedKeys.length
            ? parsedKeys
            : [layerKey].filter(Boolean)

        return {
            action,
            documentId: button.getAttribute('data-document-id') || '',
            layerKey,
            layerKeys,
            visible:
                action === 'only' ||
                button.getAttribute('data-pcb-layer-visible') === 'false'
        }
    }

    /**
     * Parses the optional JSON-encoded layer key list from a layer control.
     * @param {any} button Button-like element.
     * @returns {string[]}
     */
    static #parseLayerKeysAttribute(button) {
        const raw = button.getAttribute('data-pcb-layer-keys') || ''
        if (!raw) return []

        try {
            const parsed = JSON.parse(raw)
            return Array.isArray(parsed)
                ? parsed
                      .map((layerKey) => String(layerKey || ''))
                      .filter(Boolean)
                : []
        } catch (_error) {
            return []
        }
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
     * Applies the current component search query to rendered rows.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {string} rawQuery Search query.
     * @returns {void}
     */
    static #applyComponentFilter(mount, rawQuery) {
        const groups = [
            ...(mount?.querySelectorAll?.('[data-component-group]') || [])
        ].map((group) => ({
            group,
            rows: [
                ...(group.querySelectorAll?.('[data-component-search]') || [])
            ]
        }))
        // Both board sides are one list, so they are searched together.
        const rows = groups.flatMap((entry) => entry.rows)
        const visible = EcadPartSearchMatcher.select(
            rows.map((row) => row.getAttribute?.('data-component-search')),
            rawQuery
        )
        const visibleRows = new Set(
            rows.filter((_row, index) => visible[index])
        )
        for (const row of rows) {
            row.toggleAttribute?.('hidden', !visibleRows.has(row))
        }
        for (const { group, rows } of groups) {
            group.toggleAttribute?.(
                'hidden',
                !rows.some((row) => visibleRows.has(row))
            )
        }
    }

    /**
     * Applies the current layer search query to rendered rows.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {string} rawQuery Search query.
     * @returns {void}
     */
    static #applyLayerFilter(mount, rawQuery) {
        const query = String(rawQuery || '')
            .trim()
            .toLowerCase()
        const groups = mount?.querySelectorAll?.('[data-layer-group]') || []
        groups.forEach((group) => {
            let visibleRows = 0
            const rows = group.querySelectorAll?.('[data-layer-search]') || []
            rows.forEach((row) => {
                const searchText = String(
                    row.getAttribute?.('data-layer-search') || ''
                )
                const hidden = Boolean(query && !searchText.includes(query))
                row.toggleAttribute?.('hidden', hidden)
                if (!hidden) visibleRows += 1
            })
            group.toggleAttribute?.('hidden', visibleRows === 0)
        })
    }

    /**
     * Applies the current net search query to rendered rows.
     * @param {HTMLElement | null} mount Sidebar mount node.
     * @param {string} rawQuery Search query.
     * @returns {void}
     */
    static #applyNetFilter(mount, rawQuery) {
        const query = String(rawQuery || '')
            .trim()
            .toLowerCase()
        const groups = mount?.querySelectorAll?.('[data-net-group]') || []
        groups.forEach((group) => {
            let visibleRows = 0
            const rows = group.querySelectorAll?.('[data-net-search]') || []
            rows.forEach((row) => {
                const searchText = String(
                    row.getAttribute?.('data-net-search') || ''
                )
                const hidden = Boolean(query && !searchText.includes(query))
                row.toggleAttribute?.('hidden', hidden)
                if (!hidden) visibleRows += 1
            })
            group.toggleAttribute?.('hidden', visibleRows === 0)
        })
    }
}
