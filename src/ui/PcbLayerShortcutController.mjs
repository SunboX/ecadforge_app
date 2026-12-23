import { PcbLayerVisibilityModel } from '../core/PcbLayerVisibilityModel.mjs'

/** Elements that need the number keys themselves or cover the board. */
const OWN_KEYS_SELECTOR =
    'input, textarea, select, [contenteditable="true"], dialog, [role="dialog"], [aria-modal="true"]'

/** Inputs without a text have no use for number keys. */
const INPUT_TYPES_WITHOUT_TEXT = new Set([
    'range',
    'checkbox',
    'radio',
    'button'
])

/**
 * Emits PCB layer visibility changes from numeric keyboard shortcuts.
 */
export class PcbLayerShortcutController {
    #contentNode
    #keyTarget
    #documentId
    #documentModel
    #hiddenLayers
    #handleKeyDown

    /**
     * @param {HTMLElement} contentNode PCB content host.
     * @param {{ documentId?: string, documentModel?: object, hiddenLayers?: string[] }} options Shortcut options.
     */
    constructor(contentNode, options = {}) {
        this.#contentNode = contentNode
        this.#documentId = String(options.documentId || '')
        this.#documentModel = options.documentModel || null
        this.#hiddenLayers = Array.isArray(options.hiddenLayers)
            ? options.hiddenLayers.map(String)
            : []
        this.#handleKeyDown = (event) => this.#handleKeyDownEvent(event)
        // A drawing never has the focus, so its keys go to the page or to a
        // control beside it. The page is where all of them are heard.
        this.#keyTarget = contentNode?.ownerDocument || contentNode
        this.#keyTarget?.addEventListener?.('keydown', this.#handleKeyDown)
    }

    /**
     * Takes over which layers are hidden now.
     * @param {string[]} layerKeys Hidden layer keys.
     */
    set hiddenLayers(layerKeys) {
        this.#hiddenLayers = layerKeys
    }

    /**
     * Removes keyboard listeners.
     * @returns {void}
     */
    dispose() {
        this.#keyTarget?.removeEventListener?.('keydown', this.#handleKeyDown)
    }

    /**
     * Handles one numeric shortcut.
     * @param {KeyboardEvent} event Key event.
     * @returns {void}
     */
    #handleKeyDownEvent(event) {
        if (!PcbLayerShortcutController.#isLayerShortcut(event)) return
        if (PcbLayerShortcutController.#needsOwnKeys(event.target)) return

        const layer = this.#layerForKey(event.key)
        if (!layer) return

        event.preventDefault?.()
        event.stopPropagation?.()
        this.#emitLayerVisibilityChange(layer)
    }

    /**
     * Resolves a layer row for one numeric key.
     * @param {string} key Keyboard key.
     * @returns {{ key: string } | null}
     */
    #layerForKey(key) {
        const index = Number(key) - 1
        const layer = PcbLayerVisibilityModel.resolveLayers(
            this.#documentModel
        )[index]
        if (!layer) return null

        return {
            key: PcbLayerVisibilityModel.resolveLayerKey(layer, index)
        }
    }

    /**
     * Emits a layer visibility change through the content node.
     * @param {{ key: string }} layer Layer row.
     * @returns {void}
     */
    #emitLayerVisibilityChange(layer) {
        const visible = PcbLayerVisibilityModel.isLayerHidden(
            { [this.#documentId]: this.#hiddenLayers },
            this.#documentId,
            layer.key
        )
        const detail = {
            documentId: this.#documentId,
            layerKey: layer.key,
            visible,
            source: 'pcb-layer-shortcut'
        }

        if (
            typeof this.#contentNode?.dispatchEvent === 'function' &&
            typeof CustomEvent === 'function'
        ) {
            this.#contentNode.dispatchEvent(
                new CustomEvent('pcb-layer-visibility-change', {
                    bubbles: true,
                    detail
                })
            )
            return
        }

        this.#contentNode?.dispatch?.('pcb-layer-visibility-change', { detail })
    }

    /**
     * Returns true when the event is an unmodified numeric layer shortcut.
     * @param {KeyboardEvent} event Key event.
     * @returns {boolean}
     */
    static #isLayerShortcut(event) {
        return (
            /^[1-9]$/u.test(String(event.key || '')) &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey
        )
    }

    /**
     * Returns true when the key belongs to a field or an open dialog.
     * @param {unknown} target Event target.
     * @returns {boolean}
     */
    static #needsOwnKeys(target) {
        const owner = PcbLayerShortcutController.#keyOwner(target)
        return Boolean(
            INPUT_TYPES_WITHOUT_TEXT.has(owner?.type)
                ? PcbLayerShortcutController.#keyOwner(owner.parentElement)
                : owner
        )
    }

    /**
     * Returns the closest element that keeps its keys.
     * @param {unknown} node Event target or an element around it.
     * @returns {{ type?: string, parentElement?: any } | null}
     */
    static #keyOwner(node) {
        return node &&
            typeof node === 'object' &&
            typeof node.closest === 'function'
            ? node.closest(OWN_KEYS_SELECTOR)
            : null
    }
}
