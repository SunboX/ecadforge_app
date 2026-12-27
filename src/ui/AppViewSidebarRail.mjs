import { AppViewPcbComponentScroller } from './AppViewPcbComponentScroller.mjs'
import { AppViewSidebarScrollState } from './AppViewSidebarScrollState.mjs'
import { AppViewSupport } from './AppViewSupport.mjs'
import { MarkupUpdater } from './MarkupUpdater.mjs'
import { RenderedFocusKeeper } from './RenderedFocusKeeper.mjs'
import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'
import { ViewerSidebarRenderer } from './ViewerSidebarRenderer.mjs'

/** Element that the controller of the 3D view fills. */
const FOREIGN_ELEMENTS = '[data-scene-3d-adjustment-host]'

/**
 * Shows the sidebar of the viewer in the page.
 */
export class AppViewSidebarRail {
    /** @type {any} */
    #node

    /** @type {any} */
    #stageNode

    /** @type {(key: string) => string} */
    #translate

    /** @type {import('./AppViewSidebarFilterState.mjs').AppViewSidebarFilterState} */
    #filterState

    /** @type {import('./KicadSheetTreeController.mjs').KicadSheetTreeController | undefined} */
    #sheets

    /** @type {(railNode: any) => void} */
    #onMount

    /** @type {string} */
    #markup = ''

    /** @type {boolean} */
    #isCollapsed = false

    /** @type {string} */
    #documentId = ''

    /**
     * @param {{ sheets?: import('./KicadSheetTreeController.mjs').KicadSheetTreeController, node: any, stageNode: any, translate: (key: string) => string, filterState: import('./AppViewSidebarFilterState.mjs').AppViewSidebarFilterState, onMount: (railNode: any) => void }} options Nodes of the page, texts, remembered filter, and the callback for a mounted sidebar, or null without one.
     */
    constructor(options) {
        this.#sheets = options.sheets
        this.#node = options.node
        this.#stageNode = options.stageNode
        this.#translate = options.translate
        this.#filterState = options.filterState
        this.#onMount = options.onMount
    }

    /**
     * Shows the sidebar for a snapshot of the app.
     * @param {{ activeSidebarTab?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, documents?: { id: string, documentModel: any }[], activeDocumentId?: string, sessionAssets?: any[], documentModel: any, earlyDrawing?: any }} snapshot Snapshot.
     * @param {{ keepsComponentRow?: boolean, keepsNetRow?: boolean }} [options] Whether the selected rows may stay where they are.
     * @returns {void}
     */
    render(snapshot, options = {}) {
        const sheetTree = this.#sheets?.render(snapshot)
        if (!this.#node) return

        if (!snapshot.documentModel) {
            this.#clear()
            // A drawing whose document is still being read gets its final place
            // beside the empty sidebar.
            if (ViewerModeClassRenderer.isViewerMode(snapshot)) this.#open()
            return
        }

        const sidebarSnapshot = Object.create(snapshot, {
            sheetTree: { value: sheetTree, enumerable: true },
            documents: {
                value: AppViewSupport.resolveSessionDocuments(snapshot),
                enumerable: true
            }
        })
        this.#markup = ViewerSidebarRenderer.render(
            sidebarSnapshot,
            this.#translate
        )
        this.#documentId = String(snapshot.activeDocumentId || '')
        this.#open()
        this.#applyCollapsedClass()
        this.#mount()
        if (this.#isCollapsed) return

        AppViewPcbComponentScroller.scrollSelectedIntoView(
            this.#node,
            snapshot,
            { suppressScroll: options.keepsComponentRow }
        )
        AppViewPcbComponentScroller.scrollSelectedNetIntoView(
            this.#node,
            snapshot,
            { suppressScroll: options.keepsNetRow }
        )
    }

    /**
     * Hides the sidebar behind a button, or shows it again.
     * @param {boolean} isCollapsed Whether the sidebar is hidden.
     * @returns {void}
     */
    setCollapsed(isCollapsed) {
        this.#isCollapsed = Boolean(isCollapsed)
        this.#applyCollapsedClass()
        if (this.#node && this.#markup) this.#mount()
    }

    /**
     * Makes room for the sidebar.
     * @returns {void}
     */
    #open() {
        this.#node.removeAttribute('hidden')
        this.#stageNode?.classList.add('is-sidebar-visible')
    }

    /**
     * Brings the current markup into the page. A control that is replaced hands
     * the focus on to its new version.
     * @returns {void}
     */
    #mount() {
        RenderedFocusKeeper.keep(this.#node, () => this.#write())
    }

    /**
     * Writes the current markup into the page.
     * @returns {void}
     */
    #write() {
        const markup = this.#isCollapsed
            ? ViewerSidebarRenderer.renderCollapsedToggle(this.#translate)
            : this.#markup
        const isUpdated = MarkupUpdater.update(this.#node, markup, {
            wholeElements: FOREIGN_ELEMENTS
        })
        const scrollState = isUpdated
            ? null
            : AppViewSidebarScrollState.capture(this.#node)
        if (!isUpdated) this.#node.innerHTML = markup
        this.#onMount(this.#node)
        if (this.#isCollapsed) return

        this.#sheets?.restore(this.#node)
        this.#filterState.restoreComponentFilter(this.#node, {
            activeDocumentId: this.#documentId
        })
        AppViewSidebarScrollState.restore(this.#node, scrollState)
    }

    /**
     * Removes the sidebar.
     * @returns {void}
     */
    #clear() {
        this.#node.innerHTML = ''
        this.#markup = ''
        this.#isCollapsed = false
        this.#node.setAttribute('hidden', 'hidden')
        this.#stageNode?.classList.remove('is-sidebar-visible')
        this.#applyCollapsedClass()
        this.#onMount(null)
    }

    /**
     * Mirrors the collapsed state onto the layout nodes.
     * @returns {void}
     */
    #applyCollapsedClass() {
        const action = this.#isCollapsed ? 'add' : 'remove'
        this.#node?.classList[action]('is-sidebar-collapsed')
        this.#stageNode?.classList[action]('is-sidebar-collapsed')
    }
}
