import { Scene3dControllerFactory } from '../Scene3dControllerFactory.mjs'
import { ViewDeepLinkState } from '../ViewDeepLinkState.mjs'
import { OpenedFiles } from '../core/OpenedFiles.mjs'
import { EcadDocumentDiagnostics } from '../core/ecad/EcadDocumentDiagnostics.mjs'
import { AppViewRenderGraph } from './AppViewRenderGraph.mjs'
import { AppViewBomPanelRenderer } from './AppViewBomPanelRenderer.mjs'
import { KicadSheetTreeController } from './KicadSheetTreeController.mjs'
import { DocumentRailRenderer } from './DocumentRailRenderer.mjs'
import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'
import { HeroPreviewController } from './HeroPreviewController.mjs'
import { AppViewDownloadHelper } from './AppViewDownloadHelper.mjs'
import { AppViewComponentSelectionScrollGuard } from './AppViewComponentSelectionScrollGuard.mjs'
import { AppViewEarlyDrawingPanel } from './AppViewEarlyDrawingPanel.mjs'
import { AppViewPcbContentReuseModel } from './AppViewPcbContentReuseModel.mjs'
import { AppViewPcbControllerBinder } from './AppViewPcbControllerBinder.mjs'
import { AppViewPcbInteractionPreviewStore } from './AppViewPcbInteractionPreviewStore.mjs'
import { AppViewPcbInteractionPreviewUpdater } from './AppViewPcbInteractionPreviewUpdater.mjs'
import { AppViewGerberRenderSelectionStore } from './AppViewGerberRenderSelectionStore.mjs'
import { AppViewPcbStylerTipController } from './AppViewPcbStylerTipController.mjs'
import { AppViewScene3dPanelController } from './AppViewScene3dPanelController.mjs'
import { AppViewSchematicPanelRenderer } from './AppViewSchematicPanelRenderer.mjs'
import { AppViewSidebarFilterState } from './AppViewSidebarFilterState.mjs'
import { AppViewSidebarRail } from './AppViewSidebarRail.mjs'
import { AppViewLocalFileBinder } from './AppViewLocalFileBinder.mjs'
import { RenderedFocusKeeper } from './RenderedFocusKeeper.mjs'
import { Scene3dPreloadScheduler } from './Scene3dPreloadScheduler.mjs'
import { ViewTabIntent } from './ViewTabIntent.mjs'
import { UiText } from './UiText.mjs'
import { ViewerEmptyStateRenderer } from './ViewerEmptyStateRenderer.mjs'
import { ViewerSidebarEventBinder } from './ViewerSidebarEventBinder.mjs'
import { AppViewExportProgressDialog } from './AppViewExportProgressDialog.mjs'
import { AppViewStatusMessageController } from './AppViewStatusMessageController.mjs'
import { AppViewSupport } from './AppViewSupport.mjs'
/**
 * DOM rendering and event binding helper.
 */
export class AppView {
    /** @type {Document} */
    #document
    /** @type {HTMLInputElement | null} */
    #fileInput
    /** @type {HTMLInputElement | null} */
    #folderInput
    /** @type {HTMLElement | null} */
    #dropZone
    /** @type {HTMLAnchorElement | null} */
    #brandHomeLink
    /** @type {AppViewStatusMessageController} */
    #statusMessages
    /** @type {((notice: { message: string, status: string }) => void) | undefined} */
    #onStatus
    /** @type {HTMLElement | null} */
    #versionNode
    /** @type {HTMLSelectElement | null} */
    #localeSelect
    /** @type {HTMLElement | null} */
    #viewerStageNode
    /** @type {HTMLElement | null} */
    #documentRailNode
    /** @type {AppViewSidebarRail} */
    #sidebarRail
    /** @type {object | null} */
    #lastSnapshot = null
    /** @type {AppViewRenderGraph} */
    #renderGraph
    /** @type {AppViewGerberRenderSelectionStore} */
    #gerberRenderSelections
    /** @type {AppViewSidebarFilterState} */
    #sidebarFilterState
    /** @type {HTMLElement | null} */
    #contentNode

    /** @type {HTMLElement | null} */
    #tabsNode

    /** @type {HTMLFormElement | null} */
    #githubOpenForm

    /** @type {HTMLInputElement | null} */
    #githubUrlInput

    /** @type {Storage | null} */
    #storage

    /** @type {(key: string) => string} */
    #translate

    /** @type {import('./SchematicViewController.mjs').SchematicViewController | null} */
    #schematicViewController = null
    /** @type {KicadSheetTreeController} */
    #sheets

    /** @type {import('./PcbViewController.mjs').PcbViewController | null} */
    #pcbViewController = null

    #earlyDrawingPanel = new AppViewEarlyDrawingPanel()

    /** @type {((change: { documentId: string, componentKey: string, source?: string }) => void) | null} */
    #pcbComponentSelectionCallback = null

    /** @type {((change: { documentId: string, netName: string, source?: string }) => void) | null} */
    #pcbNetSelectionCallback = null

    /** @type {AppViewPcbInteractionPreviewStore} */
    #pcbInteractionPreviewStore

    /** @type {AppViewPcbInteractionPreviewUpdater} */
    #pcbInteractionPreviewUpdater

    /** @type {((change: { documentModel?: object, sessionAssets?: object[] }) => void) | null} */
    #sessionAssetsResolvedCallback = null

    /** @type {AppViewComponentSelectionScrollGuard} */
    #componentSelectionScrollGuard

    /** @type {boolean} */
    #suppressNextNetScroll

    /** @type {AppViewScene3dPanelController} */
    #scene3dPanelController

    /** @type {Scene3dPreloadScheduler} */
    #scene3dPreload

    /** @type {AppViewPcbStylerTipController} */
    #pcbStylerTipController

    /** @type {AppViewExportProgressDialog} */
    #exportProgressDialog

    #heroPreviewController

    /** @type {(viewportNode: HTMLElement, documentModel: any, options?: { documentId?: string, onComponentSelectionChange?: ((change: { documentId: string, componentKey: string, source?: string }) => void) | null, onSessionAssetsResolved?: ((change: { documentModel?: object, sessionAssets?: object[] }) => void) | null, sessionAssets?: any[], autoSearchMissingModels?: boolean, setLoadingVisible?: (visible: boolean) => void, translate?: ((key: string) => string) | null }) => any} */
    #createScene3dController

    /**
     * @param {Document} documentRef
     * @param {{ createScene3dController?: (viewportNode: HTMLElement, documentModel: any, options?: { documentId?: string, onComponentSelectionChange?: ((change: { documentId: string, componentKey: string, source?: string }) => void) | null, onSessionAssetsResolved?: ((change: { documentModel?: object, sessionAssets?: object[] }) => void) | null, sessionAssets?: any[], autoSearchMissingModels?: boolean, setLoadingVisible?: (visible: boolean) => void, translate?: ((key: string) => string) | null }) => any, translate?: ((key: string) => string) | null, storage?: Storage | null, onStatus?: (notice: { message: string, status: string }) => void, onLoadingChange?: (source: 'preview' | 'export', visible: boolean, fraction?: number) => void }} [options]
     */
    constructor(documentRef, options = {}) {
        this.#document = documentRef
        this.#fileInput = this.#document.querySelector('#fileInput')
        this.#folderInput = this.#document.querySelector('#folderInput')
        this.#dropZone = this.#document.querySelector('#dropZone')
        this.#brandHomeLink = this.#document.querySelector('#brandHomeLink')
        this.#statusMessages = new AppViewStatusMessageController(documentRef)
        this.#onStatus = options.onStatus
        this.#versionNode = this.#document.querySelector('#appVersion')
        this.#localeSelect = this.#document.querySelector('#localeSelect')
        this.#viewerStageNode = this.#document.querySelector('#viewerStage')
        this.#documentRailNode = this.#document.querySelector('#documentRail')
        this.#gerberRenderSelections = new AppViewGerberRenderSelectionStore()
        this.#sidebarFilterState = new AppViewSidebarFilterState()
        this.#contentNode = this.#document.querySelector('#viewContent')
        this.#tabsNode = this.#document.querySelector('#viewTabs')
        this.#githubOpenForm = this.#document.querySelector('#githubOpenForm')
        this.#githubUrlInput = this.#document.querySelector('#githubUrlInput')
        this.#storage =
            options.storage === undefined
                ? AppViewSupport.resolveBrowserStorage(this.#document)
                : options.storage
        this.#translate = UiText.createTranslator(options.translate || null)
        this.#pcbInteractionPreviewStore =
            new AppViewPcbInteractionPreviewStore()
        this.#pcbInteractionPreviewUpdater =
            new AppViewPcbInteractionPreviewUpdater(this.#translate)
        this.#componentSelectionScrollGuard =
            new AppViewComponentSelectionScrollGuard()
        this.#suppressNextNetScroll = false
        this.#scene3dPanelController = new AppViewScene3dPanelController()
        this.#sheets = new KicadSheetTreeController(
            documentRef,
            this.#translate
        )
        this.#sidebarRail = new AppViewSidebarRail({
            sheets: this.#sheets,
            node: this.#documentRailNode,
            stageNode: this.#viewerStageNode,
            translate: this.#translate,
            filterState: this.#sidebarFilterState,
            onMount: (railNode) =>
                this.#scene3dPanelController.setAdjustmentHostFromRail(railNode)
        })
        this.#pcbStylerTipController = new AppViewPcbStylerTipController(
            this.#document,
            {
                viewerStageNode: this.#viewerStageNode,
                storage: this.#storage,
                translate: this.#translate
            }
        )
        this.#exportProgressDialog = new AppViewExportProgressDialog(
            documentRef,
            {
                onLoadingChange: (visible, fraction) =>
                    options.onLoadingChange?.('export', visible, fraction)
            }
        )
        const entryModuleUrl = new URL('../main.mjs', import.meta.url).href
        this.#createScene3dController =
            options.createScene3dController ||
            Scene3dControllerFactory.create(entryModuleUrl)
        this.#scene3dPreload = new Scene3dPreloadScheduler(
            this.#createScene3dController.preload,
            entryModuleUrl
        )
        this.#heroPreviewController = new HeroPreviewController(documentRef, {
            createScene3dController: this.#createScene3dController,
            translate: this.#translate,
            onLoadingChange: (visible) =>
                options.onLoadingChange?.('preview', visible)
        })
        this.#renderGraph = new AppViewRenderGraph({
            document: this.#document,
            statusNode: this.#document.querySelector('#statusMessage'),
            localeSelect: this.#localeSelect,
            tabsNode: this.#tabsNode,
            renderPreviewLocale: (locale) =>
                this.#heroPreviewController.setLocale(locale),
            renderSidebar: (snapshot) => this.#renderDocumentRail(snapshot),
            renderContent: (snapshot) =>
                RenderedFocusKeeper.keep(this.#contentNode, () =>
                    this.#renderContent(snapshot)
                )
        })
        this.#pcbStylerTipController.bindDismiss()
        ViewerSidebarEventBinder.bindSidebarCollapseToggle(
            this.#documentRailNode,
            (collapsed) => this.#sidebarRail.setCollapsed(collapsed)
        )
        ViewerSidebarEventBinder.bindComponentDetailCopy(this.#documentRailNode)
        this.#sidebarFilterState.bindComponentFilter(
            this.#documentRailNode,
            () => this.#lastSnapshot
        )
        ViewerSidebarEventBinder.bindLayerFilter(this.#documentRailNode)
        ViewerSidebarEventBinder.bindNetFilter(this.#documentRailNode)
        ViewerSidebarEventBinder.bindScene3dModelZipExport(
            this.#documentRailNode,
            () => this.#scene3dPanelController.triggerModelArchiveExport()
        )
        ViewerSidebarEventBinder.bindGerberRenderSelection(
            this.#documentRailNode,
            (change) => this.#handleGerberRenderSelection(change)
        )
    }

    /**
     * Renders one full state snapshot.
     * @param {{ activeView: string, activeSidebarTab?: string, locale: string, parseStatus: string, statusMessage: string, activeFileName: string, documents?: { id: string, documentModel: any }[], activeDocumentId?: string, documentModel: any }} snapshot
     * @param {PropertyKey[][] | null} [changedPaths] Changed state paths, or null when unknown.
     */
    render(snapshot, changedPaths = null) {
        this.#heroPreviewController.setActive(
            snapshot.parseStatus !== 'loading' &&
                !ViewerModeClassRenderer.isViewerMode(snapshot)
        )
        const renderSnapshot = this.#pcbInteractionPreviewStore.withPreview(
            this.#withGerberRenderSelections(snapshot)
        )
        this.#lastSnapshot = renderSnapshot
        this.#statusMessages.render(snapshot, changedPaths)
        this.#renderGraph.render(renderSnapshot, changedPaths)
    }

    /**
     * Returns bounded render graph statistics for runtime diagnostics.
     * @returns {{ computations: number, dependencies: number, readerEdges: number }}
     */
    getRenderStatistics() {
        return this.#renderGraph.getStatistics()
    }

    /**
     * Shows a status message that is not part of the app state.
     * @param {string} value Localized message.
     * @param {string} [status] Kind of the message: `ready`, `loading`, or `error`.
     */
    setStatus(value, status = 'ready') {
        this.#statusMessages.show(value, status)
        this.#onStatus?.({ message: value, status })
    }

    /** @param {string} version App version. */
    setVersion(version) {
        if (this.#versionNode) {
            this.#versionNode.textContent = version || '—'
        }
    }

    /**
     * Stores the parsed demo documents used by the landing preview.
     * @param {any[]} models Parsed demo document models.
     * @param {(signal: AbortSignal) => Promise<object[]>} [loadModelAssets] Lazy 3D models for this demo.
     * @returns {void}
     */
    setHeroPreviewDocuments(models, loadModelAssets) {
        this.#heroPreviewController.setDocuments(models, loadModelAssets)
    }

    /** Replace a pending preview with its localized unavailable state. */
    showHeroPreviewUnavailable() {
        this.#heroPreviewController.setDocuments([])
    }

    /**
     * Binds file input changes.
     * @param {(files: File[], intake?: any) => void} callback
     * @param {object} [activity] Optional progress indicator for folder enumeration.
     * @param {(messageKey: string) => void} [onFolderProblem] Receives the message key when a chosen folder opens nothing.
     * @param {() => any} [onChosen] Called before a folder is searched; its result goes to the callback.
     */
    bindFileSelection(callback, activity, onFolderProblem, onChosen) {
        AppViewLocalFileBinder.bind({
            activity,
            fileInput: this.#fileInput,
            folderInput: this.#folderInput,
            windowRef: this.#document.defaultView || globalThis,
            callback,
            onFolderProblem,
            onChosen
        })
    }

    /**
     * Binds drops of files and folders anywhere on the page.
     * @param {(files: File[], intake?: any) => void} callback
     * @param {object} [activity] Optional progress indicator for folder enumeration.
     * @param {(messageKey: string) => void} [onFolderProblem] Receives the message key when a dropped folder opens nothing.
     * @param {() => any} [onChosen] Called before a folder is searched; its result goes to the callback.
     */
    bindDrop(callback, activity, onFolderProblem, onChosen) {
        AppViewLocalFileBinder.bindDrop({
            activity,
            documentRef: this.#document,
            panels: [this.#dropZone, this.#viewerStageNode],
            callback,
            onFolderProblem,
            onChosen
        })
    }

    /**
     * Binds tab/button view changes.
     * @param {(viewName: string) => void} callback
     */
    bindViewChange(callback) {
        this.#tabsNode?.addEventListener('click', (event) => {
            this.#handleViewSelection(
                event,
                '[data-view]',
                'data-view',
                (viewName) => {
                    ViewDeepLinkState.update(viewName)
                    callback(viewName)
                }
            )
        })
    }

    /**
     * Binds the moment before somebody opens a view.
     * @param {(viewName: string) => void} callback Gets the view.
     * @returns {void}
     */
    bindViewIntent(callback) {
        ViewTabIntent.bind(this.#tabsNode, callback)
    }

    /**
     * Prepares the 3D scene of a document whose 3D view is about to open.
     * @param {{ documentModel: object, sessionAssets: any[], autoSearchMissingModels: boolean }} request Document of the view, with the files and options for its models.
     * @returns {Promise<void>}
     */
    async prepareScene3d({ documentModel, ...options }) {
        // The view of a board that was open before is still there.
        if (
            this.#scene3dPanelController.canReuse(
                documentModel,
                options.sessionAssets
            )
        ) {
            return
        }
        const mayLoad = await this.#scene3dPreload.mayLoad()
        // A view that opened meanwhile prepares its scene itself.
        if (!mayLoad || this.#lastSnapshot?.activeView === '3d') return
        await this.#createScene3dController
            .prepareScene?.(documentModel, options)
            .catch(() => {})
    }

    /**
     * Binds the brand lockup to return to the landing page view.
     * @param {() => void} callback
     * @returns {void}
     */
    bindHomeNavigation(callback) {
        this.#brandHomeLink?.addEventListener('click', (event) => {
            event.preventDefault()
            ViewDeepLinkState.reset()
            callback()
        })
    }

    /** @param {(documentId: string) => void} callback Document selected in the rail or drawing. */
    bindDocumentSelection(callback) {
        this.#sheets.bind(this.#documentRailNode, callback)
    }

    /** @param {string} file File named by a sheet symbol. */
    #openSheet(file) {
        if (this.#sheets.follow(this.#lastSnapshot, file)) return
        const unavailable = this.#translate('preview.unavailable')
        this.setStatus(file + ' – ' + unavailable, 'error')
    }

    /** @param {(tabName: string) => void} callback Sidebar tab selection. */
    bindSidebarTabSelection(callback) {
        ViewerSidebarEventBinder.bindSidebarTabSelection(
            this.#documentRailNode,
            callback
        )
    }

    /** @param {(choice: object) => void} callback Manual KiCad worksheet selection. */
    bindWorksheetChange(callback) {
        ViewerSidebarEventBinder.bindWorksheetChange(
            this.#documentRailNode,
            callback
        )
    }

    /** @param {(mode: 'auto' | 'source' | 'empty') => void} callback Drawing sheet preference callback. */
    bindDrawingSheetChange(callback) {
        ViewerSidebarEventBinder.bindDrawingSheetChange(
            this.#documentRailNode,
            callback
        )
    }

    /**
     * Binds PCB layer visibility row clicks.
     * @param {(change: { documentId: string, layerKey: string, visible: boolean }) => void} callback
     * @returns {void}
     */
    bindPcbLayerVisibilityChange(callback) {
        const onChange = this.#withWholeGerberBoard(callback)
        ViewerSidebarEventBinder.bindPcbLayerVisibilityChange(
            this.#documentRailNode,
            onChange
        )
        ViewerSidebarEventBinder.bindPcbLayerVisibilityChange(
            this.#contentNode,
            onChange
        )
    }

    /**
     * Binds PCB object opacity slider changes.
     * @param {(change: { documentId: string, objectKey: string, opacity: number }) => void} callback
     * @returns {void}
     */
    bindPcbObjectOpacityChange(callback) {
        ViewerSidebarEventBinder.bindPcbObjectOpacityChange(
            this.#documentRailNode,
            callback
        )
    }

    /**
     * Binds PCB object visibility changes from rendered view controls.
     * @param {(change: { documentId: string, objectKey: string, visible: boolean, source?: string }) => void} callback
     * @returns {void}
     */
    bindPcbObjectVisibilityChange(callback) {
        ViewerSidebarEventBinder.bindPcbObjectVisibilityChange(
            this.#contentNode,
            callback
        )
    }

    /**
     * Binds PCB component selection row clicks.
     * @param {(change: { documentId: string, componentKey: string, source?: string }) => void} callback
     * @returns {void}
     */
    bindPcbComponentSelectionChange(callback) {
        this.#pcbComponentSelectionCallback =
            typeof callback === 'function' ? callback : null
        ViewerSidebarEventBinder.bindPcbComponentSelectionChange(
            this.#documentRailNode,
            (change) => {
                this.#componentSelectionScrollGuard.runSidebarSelection(
                    change,
                    this.#pcbComponentSelectionCallback
                )
            }
        )
    }

    /**
     * Binds PCB and schematic net selection row clicks.
     * @param {(change: { documentId: string, netName: string, source?: string }) => void} callback
     * @returns {void}
     */
    bindPcbNetSelectionChange(callback) {
        this.#pcbNetSelectionCallback =
            typeof callback === 'function' ? callback : null
        ViewerSidebarEventBinder.bindPcbNetSelectionChange(
            this.#documentRailNode,
            (change) => {
                this.#suppressNextNetScroll = true
                try {
                    this.#pcbNetSelectionCallback?.(change)
                } finally {
                    this.#suppressNextNetScroll = false
                }
            }
        )
    }

    /**
     * Binds PCB layer preset buttons.
     * @param {(change: { documentId: string, preset: string }) => void} callback
     * @returns {void}
     */
    bindPcbLayerPresetSelection(callback) {
        ViewerSidebarEventBinder.bindPcbLayerPresetSelection(
            this.#documentRailNode,
            this.#withWholeGerberBoard(callback)
        )
    }

    /**
     * Binds selected-part export buttons.
     * @param {(change: { documentId: string, componentKey: string, format: string }) => void | Promise<void>} callback
     * @returns {void}
     */
    bindSelectedPartExport(callback) {
        ViewerSidebarEventBinder.bindSelectedPartExport(
            this.#documentRailNode,
            callback
        )
    }

    /**
     * Binds whole-PCB assembly export buttons.
     * @param {(change: { documentId: string, format: string }) => void | Promise<void>} callback
     * @returns {void}
     */
    bindPcbAssemblyExport(callback) {
        ViewerSidebarEventBinder.bindPcbAssemblyExport(
            this.#documentRailNode,
            callback
        )
    }

    /**
     * Binds 3D scene asset resolution updates.
     * @param {(change: { documentModel?: object, sessionAssets?: object[] }) => void} callback Resolved assets callback.
     * @returns {void}
     */
    bindSessionAssetsResolved(callback) {
        this.#sessionAssetsResolvedCallback =
            typeof callback === 'function' ? callback : null
    }

    /**
     * Emits a rendered-view component selection and clears sidebar scroll memory.
     * @param {{ documentId?: string, componentKey?: string, source?: string }} change Selection event.
     * @param {{ isFollowed?: boolean }} [options] Whether the net selection of the same click follows at once.
     * @returns {void}
     */
    #handleRenderedComponentSelection(change, options) {
        this.#componentSelectionScrollGuard.clearSidebarSelection()
        this.#pcbComponentSelectionCallback?.(change, options)
    }

    /**
     * Downloads bytes through a temporary browser anchor.
     * @param {string} fileName Download file name.
     * @param {Uint8Array} bytes Download bytes.
     * @param {string} [contentType] MIME content type.
     * @returns {void}
     */
    downloadBytes(fileName, bytes, contentType = 'application/octet-stream') {
        AppViewDownloadHelper.downloadBytes(
            this.#document,
            fileName,
            bytes,
            contentType
        )
    }

    /**
     * Opens the export progress dialog.
     * @param {{ title?: string, message?: string, value?: number }} progress Initial progress state.
     * @returns {void}
     */
    showExportProgress(progress) {
        this.#exportProgressDialog.show(progress)
    }

    /**
     * Updates the active export progress dialog.
     * @param {{ title?: string, message?: string, value?: number }} progress Progress update.
     * @returns {void}
     */
    updateExportProgress(progress) {
        this.#exportProgressDialog.update(progress)
    }

    /**
     * Closes the active export progress dialog.
     * @returns {void}
     */
    hideExportProgress() {
        this.#exportProgressDialog.hide()
    }

    /**
     * Binds the 3D missing model search preference checkbox.
     * @param {(enabled: boolean) => void} callback Preference callback.
     * @returns {void}
     */
    bindModelSearchPreferenceChange(callback) {
        this.#document.addEventListener('change', (event) => {
            const input = AppViewSupport.closest(
                event.target,
                '[data-scene-3d-model-search]'
            )
            if (input) callback(input.checked)
        })
    }

    /**
     * Binds bundled demo buttons.
     * @param {(demoId: string) => void | Promise<void>} callback
     * @returns {void}
     */
    bindDemoSelection(callback) {
        this.#document.addEventListener('click', (event) => {
            const button = AppViewSupport.closest(
                event.target,
                '[data-demo-id]'
            )
            if (!button) return

            event.preventDefault()
            callback(button.dataset.demoId || '')
        })
    }

    /**
     * Binds local-open CTA clicks.
     * @param {() => void} callback
     * @returns {void}
     */
    bindLocalOpen(callback) {
        this.#document.addEventListener('click', (event) => {
            if (AppViewSupport.closest(event.target, '[data-local-open]')) {
                callback()
            }
        })
    }

    /**
     * Binds the GitHub URL form.
     * @param {(url: string) => void | Promise<void>} callback
     * @returns {void}
     */
    bindGitHubOpen(callback) {
        this.#githubOpenForm?.addEventListener('submit', (event) => {
            event.preventDefault()
            const value = String(this.#githubUrlInput?.value || '').trim()
            if (!value) return
            callback(value)
        })
    }

    /**
     * Binds PCB Styler crosslink clicks.
     * @param {() => void} callback
     * @returns {void}
     */
    bindPcbStylerClick(callback) {
        this.#pcbStylerTipController.bindClick(callback)
    }

    /**
     * Updates the contextual PCB Styler crosslink.
     * @param {string} url Link URL.
     * @param {string} mode Link mode.
     * @returns {void}
     */
    setPcbStylerLink(url, mode) {
        this.#pcbStylerTipController.setLink(url, mode)
    }

    /**
     * Hides the PCB Styler crosslink when returning to landing mode.
     * @returns {void}
     */
    clearPcbStylerLink() {
        this.#pcbStylerTipController.clearLink()
    }

    /**
     * Binds locale changes.
     * @param {(locale: string) => void | Promise<void>} callback
     */
    bindLocaleChange(callback) {
        this.#localeSelect?.addEventListener('change', () => {
            if (!this.#localeSelect) return
            callback(this.#localeSelect.value)
        })
    }

    /**
     * Returns true when a locale select exists in the template.
     * @returns {boolean}
     */
    hasLocaleSelect() {
        return Boolean(this.#localeSelect)
    }

    /**
     * Lets changes of the layer list lead back from chosen Gerber files to the
     * whole board, whose layers the list shows and hides.
     * @template {{ documentId?: string }} T
     * @param {(change: T) => void} callback Handler of the layer list.
     * @returns {(change: T) => void}
     */
    #withWholeGerberBoard(callback) {
        return (change) => {
            const documentId =
                change?.documentId ||
                String(this.#lastSnapshot?.activeDocumentId || '')
            if (this.#gerberRenderSelections.hasChosenFiles(documentId)) {
                this.#handleGerberRenderSelection({ documentId })
            }
            callback(change)
        }
    }

    /**
     * Applies Gerber stack/file selection from the project sidebar.
     * @param {{ documentId?: string, renderMode?: string, layerId?: string, keepsOthers?: boolean }} change Selection change. Without a render mode, the whole board is shown.
     * @returns {void}
     */
    #handleGerberRenderSelection(change) {
        const result = this.#gerberRenderSelections.apply(
            change,
            this.#lastSnapshot
        )
        if (!result) {
            return
        }

        if (
            result.documentId ===
            String(this.#lastSnapshot?.activeDocumentId || '')
        ) {
            this.#pcbViewController?.setGerberRenderSelection(result.selection)
        }

        if (this.#lastSnapshot) {
            this.#lastSnapshot = this.#withGerberRenderSelections(
                this.#lastSnapshot
            )
            this.#renderDocumentRail(this.#lastSnapshot)
        }
    }

    /**
     * Adds locally remembered Gerber render selections to an app snapshot.
     * @param {object} snapshot App state snapshot.
     * @returns {object}
     */
    #withGerberRenderSelections(snapshot) {
        return this.#gerberRenderSelections.withSelections(snapshot)
    }

    /**
     * Stores transient PCB interaction candidates for the sidebar.
     * @param {{ documentId?: string, candidates?: object[] }} change Preview change.
     * @returns {void}
     */
    #handlePcbInteractionCandidates(change) {
        this.#lastSnapshot = this.#pcbInteractionPreviewStore.handleChange(
            change,
            this.#lastSnapshot
        )
        if (!this.#lastSnapshot) return
        this.#pcbInteractionPreviewUpdater.update(
            this.#documentRailNode,
            this.#lastSnapshot
        )
    }

    /**
     * Resolves one clicked view target and emits its view name.
     * @param {Event} event
     * @param {string} selector
     * @param {string} attributeName
     * @param {(viewName: string) => void} callback
     * @returns {void}
     */
    #handleViewSelection(event, selector, attributeName, callback) {
        const button = AppViewSupport.closest(event.target, selector)
        if (!button || typeof button.getAttribute !== 'function') {
            return
        }

        event.preventDefault?.()
        callback(button.getAttribute(attributeName) || 'schematic')
    }

    /**
     * Updates the viewer sidebar for loaded sessions.
     * @param {{ activeSidebarTab?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, documents?: { id: string, documentModel: any }[], activeDocumentId?: string, sessionAssets?: any[], documentModel: any }} snapshot
     * @returns {void}
     */
    #renderDocumentRail(snapshot) {
        this.#sidebarRail.render(snapshot, {
            keepsComponentRow:
                this.#componentSelectionScrollGuard.shouldSuppress(snapshot),
            keepsNetRow: this.#suppressNextNetScroll
        })
    }

    /**
     * Updates the main tab panel content.
     * @param {{ activeView: string, activeDocumentId?: string, selectedNets?: Record<string, string>, hiddenPcbLayers?: { [documentId: string]: string[] }, parseStatus: string, sessionAssets?: any[], documentModel: any, earlyDrawing?: import('./EarlyDrawing.mjs').EarlyDrawing | null }} snapshot
     */
    #renderContent(snapshot) {
        if (!this.#contentNode) return

        if (
            AppViewPcbControllerBinder.show(
                this.#contentNode,
                this.#pcbViewController,
                snapshot
            )
        ) {
            return
        }
        if (
            AppViewSchematicPanelRenderer.show(
                this.#contentNode,
                this.#schematicViewController,
                snapshot
            )
        ) {
            return
        }

        const previousPcbSide = this.#pcbViewController?.side || 'top'
        const keepsPcbSide =
            this.#pcbViewController?.documentId ===
            String(snapshot.activeDocumentId || '')
        const shownComponentKey =
            this.#pcbViewController?.selectedComponentKey || ''
        this.#disposeSchematicViewController()
        const mount = this.#earlyDrawingPanel.release(
            this.#contentNode,
            snapshot
        )
        const preservedSchematicViewBox =
            AppViewSchematicPanelRenderer.captureViewport(
                this.#contentNode,
                snapshot
            )
        this.#disposePcbViewController()
        this.#scene3dPanelController.prepareForRender(
            this.#contentNode,
            snapshot
        )

        if (
            this.#earlyDrawingPanel.show(
                this.#contentNode,
                snapshot,
                this.#translate
            )
        ) {
            return
        }

        // Read last, so an open document is not rendered again by the status.
        if (!snapshot.documentModel && snapshot.parseStatus === 'loading') {
            AppViewSchematicPanelRenderer.clear(this.#contentNode)
            this.#contentNode.innerHTML =
                '<section class="viewer-loading"><div class="viewer-loading__pulse"></div><p>' +
                AppViewSupport.escapeHtml(this.#translate('status.loading')) +
                '</p></section>'
            return
        }

        if (!snapshot.documentModel) {
            AppViewSchematicPanelRenderer.clear(this.#contentNode)
            this.#contentNode.innerHTML = ViewerEmptyStateRenderer.render(
                this.#translate
            )
            return
        }

        const onComponentSelectionChange = (change, options) =>
            this.#handleRenderedComponentSelection(change, options)
        if (snapshot.activeView === 'schematic') {
            this.#schematicViewController =
                AppViewSchematicPanelRenderer.render({
                    contentNode: this.#contentNode,
                    snapshot,
                    preservedViewBox: preservedSchematicViewBox,
                    onSheetSelection: (file) => this.#openSheet(file),
                    mount,
                    onComponentSelectionChange,
                    onNetSelectionChange: this.#pcbNetSelectionCallback
                })
            return
        }

        AppViewSchematicPanelRenderer.clear(this.#contentNode)

        if (snapshot.activeView === 'pcb') {
            this.#pcbViewController = AppViewPcbControllerBinder.attach({
                contentNode: this.#contentNode,
                snapshot,
                side: previousPcbSide,
                keepsSide: keepsPcbSide,
                shownComponentKey,
                mount,
                onComponentSelectionChange,
                onNetSelectionChange: this.#pcbNetSelectionCallback,
                onInteractionCandidatesChange: (change) =>
                    this.#handlePcbInteractionCandidates(change),
                showStatus: (...status) => this.setStatus(...status),
                translate: this.#translate
            })
            this.#scene3dPreload.schedule()
            return
        }

        if (snapshot.activeView === '3d') {
            const documentId = String(snapshot?.activeDocumentId || '')
            this.#scene3dPanelController.render({
                contentNode: this.#contentNode,
                documentId,
                documentModel: snapshot.documentModel,
                sessionAssets: OpenedFiles.assetsOf(
                    snapshot,
                    snapshot.documentModel
                ),
                autoSearchMissingModels:
                    snapshot.autoSearchMissingModels === true,
                renderAdjustmentControlsInSelection: false,
                selectedComponentKey:
                    snapshot.selectedPcbComponents?.[documentId] || '',
                selectedNetKey: snapshot.selectedNets?.[documentId],
                onComponentSelectionChange,
                onSessionAssetsResolved: (change) =>
                    this.#sessionAssetsResolvedCallback?.(change),
                translate: this.#translate,
                createScene3dController: this.#createScene3dController
            })
            return
        }

        if (snapshot.activeView === 'bom') {
            AppViewBomPanelRenderer.render(
                this.#contentNode,
                snapshot,
                this.#translate
            )
            return
        }

        this.#contentNode.innerHTML = DocumentRailRenderer.renderDiagnostics(
            EcadDocumentDiagnostics.resolve(snapshot.documentModel),
            this.#translate
        )
    }

    /** Disposes the active schematic view before the panel changes. */
    #disposeSchematicViewController() {
        this.#schematicViewController?.dispose()
        this.#schematicViewController = null
    }

    /** Disposes the active PCB view before the panel changes. */
    #disposePcbViewController() {
        this.#pcbViewController?.dispose()
        this.#pcbViewController = null
        AppViewPcbContentReuseModel.clear(this.#contentNode)
    }
}
