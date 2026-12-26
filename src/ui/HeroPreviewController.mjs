import { AppViewSupport } from './AppViewSupport.mjs'
import { HeroPreviewRenderer } from './HeroPreviewRenderer.mjs'

/**
 * Manages the landing-page preview switcher and its renderer-backed content.
 */
export class HeroPreviewController {
    // Match the PCB artwork in 65-preview.css, including its translucent copper pour over navy.
    static #BOARD_COLORS = Object.freeze({
        surfaceColor: 0x112436,
        edgeColor: 0x091523,
        coveredTrackColor: 0xff6647,
        coveredFillColor: 0x26303b
    })

    #previewNode
    #chipsNode
    #closeNode
    #coverImages = []
    #lastChip = null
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

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ createScene3dController?: (viewportNode: HTMLElement, documentModel: any, options?: { boardColors?: object, sessionAssets?: any[], setLoadingVisible?: (visible: boolean) => void, translate?: ((key: string) => string) | null }) => { dispose?: () => void }, translate?: ((key: string) => string) | null }} [options]
     */
    constructor(documentRef, options = {}) {
        this.#previewNode = documentRef.querySelector('#heroPreviewScreen')
        this.#chipsNode = documentRef.querySelector('#heroViewChips')
        this.#closeNode = documentRef.querySelector('#heroPreviewClose')
        this.#documentModels = []
        this.#hasReceivedDocuments = false
        this.#activeView = this.#previewNode?.dataset?.previewCover || 'pcb'
        this.#createScene3dController =
            options.createScene3dController || (() => ({ dispose() {} }))
        this.#scene3dController = null
        this.#translate = options.translate || null
        this.#locale = ''
        this.#bindSelection()
        this.#bindClose(documentRef)
    }

    /**
     * Stores parsed demo documents and refreshes the selected preview.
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
        // Keep the illustration until the visitor requests a live preview.
        // In particular, do not start WebGL just because the demo was parsed.
        if (
            this.#isLive ||
            (!this.#coverImages.length &&
                !this.#previewNode?.dataset?.previewCover)
        ) {
            this.#render()
        }
    }

    /**
     * Translate a live preview. The page translates the cover when visible.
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
            this.#lastChip = button
            const view = button.getAttribute('data-view-chip') || 'pcb'
            if (this.#isLive && view === this.#activeView) return
            this.#activeView = view
            this.#render()
        })
    }

    /**
     * Keep the original images when a page offers a return to the cover.
     * @param {Document} documentRef Browser document.
     */
    #bindClose(documentRef) {
        if (!this.#closeNode || !this.#previewNode) return
        this.#closeNode.hidden = true
        this.#coverImages = Array.from(
            this.#previewNode.querySelectorAll('img')
        )
        if (!this.#coverImages.length) return

        this.#closeNode.addEventListener('click', () => this.#restoreCover())
        const proof = this.#previewNode.closest('.hero-proof')
        proof?.addEventListener('keydown', (event) => {
            if (
                event.key === 'Escape' &&
                !event.defaultPrevented &&
                proof.contains(documentRef.activeElement)
            ) {
                this.#restoreCover()
            }
        })
    }

    /** Release the landing page canvas before a project opens. */
    leaveScene() {
        if (this.#activeView === '3d' && this.#coverImages.length) {
            this.#restoreCover(false)
        }
    }

    /**
     * Restore the original images and release any pending preview.
     * @param {boolean} [focus] Return focus only on explicit dismissal.
     */
    #restoreCover(focus = true) {
        if (!this.#isLive) return
        this.#isLive = false
        this.#disposeScene3dController()
        // A language change cannot reach images detached from the document.
        for (const image of this.#coverImages) {
            const key = image
                .getAttribute('data-i18n-attr')
                ?.match(/(?:^|,)\s*alt\s*:\s*([^,\s]+)/u)?.[1]
            const alt = key && this.#translate?.(key)
            if (alt && alt !== key) image.alt = alt
        }
        this.#previewNode.replaceChildren(...this.#coverImages)
        this.#closeNode.hidden = true
        this.#activeView = this.#previewNode.dataset?.previewCover || 'pcb'
        this.#renderChips()
        if (focus) this.#lastChip?.focus()
    }

    /** Renders the selected preview without touching main viewer state. */
    #render() {
        this.#isLive = true
        if (this.#coverImages.length) this.#closeNode.hidden = false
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
            return
        }

        const loadingNode = this.#previewNode?.querySelector(
            '[data-scene-3d-loading]'
        )
        const setLoadingVisible = (visible) => {
            if (!loadingNode) {
                return
            }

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
        this.#scene3dController?.dispose?.()
        this.#scene3dController = null
    }
}
