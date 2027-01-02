import { AppViewSupport } from './AppViewSupport.mjs'
import { HeroPreviewRenderer } from './HeroPreviewRenderer.mjs'

/**
 * Manages the landing-page preview switcher and its renderer-backed content.
 */
export class HeroPreviewController {
    // The landing page opens with this view, as if its tab had been pressed.
    static #START_VIEW = 'pcb'

    // Match the PCB artwork in 65-preview.css, including its translucent copper pour over navy.
    static #BOARD_COLORS = Object.freeze({
        surfaceColor: 0x112436,
        edgeColor: 0x091523,
        coveredTrackColor: 0xff6647,
        coveredFillColor: 0x26303b
    })

    #previewNode
    #chipsNode
    #documentModels
    #hasReceivedDocuments
    #activeView
    #createScene3dController
    #scene3dController
    #translate
    #locale
    #isLive = false
    #loadModelAssets
    #sessionAssets = null
    #pendingAssets = null
    #onLoadingChange
    #active = true
    #loading = false
    #sceneLoadingNode = null

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ createScene3dController?: (viewportNode: HTMLElement, documentModel: any, options?: { boardColors?: object, sessionAssets?: any[], setLoadingVisible?: (visible: boolean) => void, translate?: ((key: string) => string) | null }) => { dispose?: () => void }, translate?: ((key: string) => string) | null, onLoadingChange?: (visible: boolean) => void }} [options]
     */
    constructor(documentRef, options = {}) {
        this.#previewNode = documentRef.querySelector('#heroPreviewScreen')
        this.#chipsNode = documentRef.querySelector('#heroViewChips')
        this.#documentModels = []
        this.#hasReceivedDocuments = false
        this.#activeView = HeroPreviewController.#START_VIEW
        this.#createScene3dController =
            options.createScene3dController || (() => ({ dispose() {} }))
        this.#scene3dController = null
        this.#translate = options.translate || null
        this.#onLoadingChange = options.onLoadingChange
        this.#locale = ''
        this.#bindSelection()
    }

    /**
     * Stores parsed demo documents and draws the selected preview, which is the
     * board until the visitor chooses another tab.
     * @param {any[]} documentModels Parsed demo document models.
     * @param {(signal: AbortSignal) => Promise<object[]>} [loadModelAssets] Lazy 3D models for this demo.
     * @returns {void}
     */
    setDocuments(documentModels, loadModelAssets) {
        this.#loadModelAssets = loadModelAssets
        this.#sessionAssets = null
        this.#documentModels = Array.isArray(documentModels)
            ? documentModels
            : []
        this.#hasReceivedDocuments = true
        this.#render()
    }

    /**
     * Translate the preview once there is one.
     * @param {string} locale Language of the app.
     * @returns {void}
     */
    setLocale(locale) {
        if (locale === this.#locale) {
            return
        }

        this.#locale = locale
        if (this.#isLive) {
            this.#render()
        }
    }

    /** Binds landing-preview chip clicks. */
    #bindSelection() {
        this.#chipsNode?.addEventListener('click', (event) => {
            const button = AppViewSupport.closest(
                event.target,
                '[data-view-chip]'
            )
            if (!button || typeof button.getAttribute !== 'function') {
                return
            }

            event.preventDefault?.()
            const view = button.getAttribute('data-view-chip') || 'pcb'
            if (this.#isLive && view === this.#activeView) return
            this.#activeView = view
            this.#render()
        })
    }

    /**
     * Release the landing page canvas before a project opens. The start view
     * takes its place, so a return to the landing page shows the board again.
     * @param {boolean} active Whether the preview can load on the landing page.
     * @returns {void}
     */
    setActive(active) {
        if (this.#active !== active) {
            this.#active = active
            if (this.#loading) this.#onLoadingChange?.(active)
        }
        if (!active && this.#isLive && this.#activeView === '3d') {
            this.#activeView = HeroPreviewController.#START_VIEW
            this.#render()
        }
    }

    /**
     * Count a placeholder followed by a 3D spinner as one continuous load.
     * @param {boolean} visible Whether the current preview shows a loading indicator.
     */
    #setLoading(visible) {
        if (this.#loading === visible) return
        this.#loading = visible
        if (this.#active) this.#onLoadingChange?.(visible)
    }

    /** Renders the selected preview without touching main viewer state. */
    #render() {
        this.#isLive = true
        this.#disposeScene3dController()
        this.#renderChips()
        if (!this.#previewNode) {
            return
        }

        const needsModels =
            this.#activeView === '3d' &&
            this.#loadModelAssets &&
            this.#sessionAssets === null
        if (!this.#hasReceivedDocuments || needsModels) {
            this.#previewNode.innerHTML = HeroPreviewRenderer.renderLoading(
                this.#activeView,
                this.#translate
            )
            this.#setLoading(true)
            if (needsModels) this.#prepareModelAssets()
            return
        }

        this.#previewNode.innerHTML = HeroPreviewRenderer.render(
            this.#documentModels,
            this.#activeView,
            this.#translate
        )

        if (this.#activeView === '3d') {
            this.#attachScene3dController()
        } else {
            this.#setLoading(false)
        }
    }

    /**
     * Cache model files for subsequent visits. The same board can be rendered
     * without them. Ignore late responses after the visitor changes tabs.
     * @returns {Promise<void>}
     */
    async #prepareModelAssets() {
        const request = new AbortController()
        this.#pendingAssets = request
        let assets
        try {
            assets = await this.#loadModelAssets(request.signal)
        } catch {
            assets = []
        }
        if (request.signal.aborted) return
        this.#pendingAssets = null
        this.#sessionAssets = Array.isArray(assets) ? assets : []
        this.#render()
    }

    /** Updates chip pressed states. */
    #renderChips() {
        const buttons =
            this.#chipsNode?.querySelectorAll('[data-view-chip]') || []
        buttons.forEach((button) => {
            const selected =
                button.getAttribute('data-view-chip') === this.#activeView
            button.setAttribute('aria-pressed', selected ? 'true' : 'false')
        })
    }

    /** Mounts the 3D runtime with the document used for the rendered shell. */
    #attachScene3dController() {
        const documentModel = HeroPreviewRenderer.resolveDocument(
            this.#documentModels,
            '3d'
        )
        const viewportNode = this.#previewNode?.querySelector(
            '[data-scene-3d-viewport]'
        )
        if (!documentModel || !viewportNode) {
            this.#setLoading(false)
            return
        }

        const loadingNode = this.#previewNode?.querySelector(
            '[data-scene-3d-loading]'
        )
        this.#sceneLoadingNode = loadingNode
        const setLoadingVisible = (visible) => {
            // A disposed runtime may still finish after a replacement mounts.
            if (loadingNode !== this.#sceneLoadingNode) return
            this.#setLoading(Boolean(visible && loadingNode))
            if (!loadingNode) return

            if (visible) {
                loadingNode.removeAttribute?.('hidden')
                return
            }

            loadingNode.setAttribute?.('hidden', 'hidden')
        }
        setLoadingVisible(true)

        this.#scene3dController = this.#createScene3dController(
            viewportNode,
            documentModel,
            {
                fitToView: false,
                boardColors: HeroPreviewController.#BOARD_COLORS,
                sessionAssets: this.#sessionAssets ?? [],
                setLoadingVisible,
                translate: this.#translate
            }
        )
    }

    /** Disposes the landing page 3D runtime before replacing preview content. */
    #disposeScene3dController() {
        this.#pendingAssets?.abort()
        this.#pendingAssets = null
        this.#sceneLoadingNode = null
        this.#scene3dController?.dispose?.()
        this.#scene3dController = null
    }
}
