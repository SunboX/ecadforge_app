import { AppControllerWorksheet } from './AppControllerWorksheet.mjs'
import { DrawingSheetPreference } from './core/DrawingSheetPreference.mjs'
import { ImportActivityProgress } from './ui/ImportActivityProgress.mjs'
import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { EcadParserService } from './core/ecad/EcadParserService.mjs'
import { AppControllerDocumentSelection } from './AppControllerDocumentSelection.mjs'
import { AppControllerEarlyDrawing } from './AppControllerEarlyDrawing.mjs'
import { AppControllerRecentDocuments } from './AppControllerRecentDocuments.mjs'
import { AppControllerModelSearchPreferenceHandler } from './AppControllerModelSearchPreferenceHandler.mjs'
import { AppControllerMessages } from './AppControllerMessages.mjs'
import { AppControllerViewChoice } from './AppControllerViewChoice.mjs'
import { AppControllerViewIntent } from './AppControllerViewIntent.mjs'
import { ProjectFileBatches } from './ProjectFileBatches.mjs'
import { DemoFileDownload } from './DemoFileDownload.mjs'
import { DemoProjectRegistry } from './DemoProjectRegistry.mjs'
import { AppControllerParserClient } from './AppControllerParserClient.mjs'
import { AppControllerParserData } from './AppControllerParserData.mjs'
import { AppControllerParseStatus } from './AppControllerParseStatus.mjs'
import { AppControllerLocalFileParserFiles } from './AppControllerLocalFileParserFiles.mjs'
import { AppControllerDeepLinkState } from './AppControllerDeepLinkState.mjs'
import { GitHubSourceLoader } from './GitHubSourceLoader.mjs'
import { GitHubSourceModelLinker } from './GitHubSourceModelLinker.mjs'
import { StepReaderPreload } from './StepReaderPreload.mjs'
import { GitHubParsePlan } from './GitHubParsePlan.mjs'
import { AppControllerPcbStateHandlers } from './AppControllerPcbStateHandlers.mjs'
import { AppControllerPublicState } from './AppControllerPublicState.mjs'
import { AppControllerExportBindings } from './AppControllerExportBindings.mjs'
import { AppControllerSessionAssetHandler } from './AppControllerSessionAssetHandler.mjs'
import { AppControllerLifecycle } from './AppControllerLifecycle.mjs'
import { SelectedPartExportService } from './core/SelectedPartExportService.mjs'
import { PcbAssemblyExportService } from './core/PcbAssemblyExportService.mjs'
import { PcbStylerLinkState } from './PcbStylerLinkState.mjs'
import { PrivacySafeAnalytics } from './PrivacySafeAnalytics.mjs'

/**
 * Coordinates file intake, parsing, state, and rendering.
 */
export class AppController {
    /** @type {import('./core/AppState.mjs').AppState} */
    #state
    #activity
    /** @type {Set<{ finish: () => void }>} Background downloads of open projects. */
    #projectDownloads = new Set()
    /** @type {import('./ui/AppView.mjs').AppView} */
    #view
    /** @type {{ getLocale: () => string, setLocale: (locale: string) => void, translate: (key: string) => string, applyToDom: (node: Document) => void } | null} */
    #i18n
    /** @type {(() => Worker) | null} */
    #createWorker
    /** @type {AppControllerParserClient} */
    #parser

    /** @type {number} */
    #documentSequence

    /** @type {AppControllerLifecycle} */
    #lifecycle
    #viewChoice = new AppControllerViewChoice()
    #recentDocuments = new AppControllerRecentDocuments()

    /** @type {number} Steps in which files, a demo or a project were opened. */
    #openings = 0

    /** @type {(url: string) => Promise<Response>} */
    #fetcher

    /** @type {{ loadUrl: (url: string) => Promise<object>, loadGitHubPath?: (path: string, ref?: string) => Promise<object> }} */
    #githubSourceLoader

    /** @type {{ track: (eventName: string, properties?: object) => void }} */
    #analytics

    /** @type {{ export: (options: object) => Promise<{ archiveName: string, archiveBytes: Uint8Array }>, dispose?: () => void }} */
    #selectedPartExportService

    /** @type {{ export: (options: object) => Promise<{ fileName: string, bytes: Uint8Array, contentType: string, diagnostics?: object[] }>, dispose?: () => void }} */
    #pcbAssemblyExportService

    /** @type {{ resolveSessionAssets?: (documentModel: object, options: { enabled?: boolean, sessionAssets?: object[] }) => Promise<object[]> } | null} */
    #modelSearchService

    /** @type {{ type: string, id?: string, url?: string, path?: string, ref?: string, view?: string, document?: string, component?: string, net?: string, panel?: string } | null} */
    #startupSource

    /**
     * @param {{
     * state: import('./core/AppState.mjs').AppState,
     * view: import('./ui/AppView.mjs').AppView,
     * i18n?: { getLocale: () => string, setLocale: (locale: string) => void, translate: (key: string) => string, applyToDom: (node: Document) => void } | null,
     * workerFactory?: (() => Worker) | null,
     * parser?: { parseArrayBuffer?: (fileName: string, buffer: ArrayBuffer) => object, parseEntries?: (entries: { name: string, buffer: ArrayBuffer }[]) => Promise<object> | object },
     * fetcher?: (url: string, init?: RequestInit) => Promise<Response>,
     * githubSourceLoader?: { loadUrl: (url: string) => Promise<object>, loadGitHubPath?: (path: string, ref?: string) => Promise<object> },
     * activity?: import('./ui/LoadActivityIndicator.mjs').LoadActivityIndicator,
     * analytics?: { track: (eventName: string, properties?: object) => void },
     * selectedPartExportService?: { export: (options: object) => Promise<{ archiveName: string, archiveBytes: Uint8Array }>, dispose?: () => void },
     * pcbAssemblyExportService?: { export: (options: object) => Promise<{ fileName: string, bytes: Uint8Array, contentType: string, diagnostics?: object[] }>, dispose?: () => void },
     * modelSearchService?: { resolveSessionAssets?: (documentModel: object, options: { enabled?: boolean, sessionAssets?: object[] }) => Promise<object[]> } | null,
     * startupSource?: { type: string, id?: string, url?: string, path?: string, ref?: string, view?: string, document?: string, component?: string, net?: string, panel?: string } | null
     * }} dependencies
     */
    constructor(dependencies) {
        this.#state = dependencies.state
        this.#view = dependencies.view
        this.#activity = dependencies.activity
        this.#i18n = dependencies.i18n || null
        this.#createWorker = dependencies.workerFactory || null
        this.#parser = new AppControllerParserClient(
            dependencies.parser || EcadParserService
        )
        this.#documentSequence = 1
        this.#lifecycle = new AppControllerLifecycle()
        this.#fetcher =
            dependencies.fetcher ||
            (typeof globalThis.fetch === 'function'
                ? globalThis.fetch.bind(globalThis)
                : undefined)
        this.#githubSourceLoader =
            dependencies.githubSourceLoader ||
            new GitHubSourceLoader({ fetcher: this.#fetcher })
        this.#analytics =
            dependencies.analytics || PrivacySafeAnalytics.fromWindow()
        this.#selectedPartExportService =
            dependencies.selectedPartExportService ||
            new SelectedPartExportService()
        this.#pcbAssemblyExportService =
            dependencies.pcbAssemblyExportService ||
            new PcbAssemblyExportService()
        this.#modelSearchService = dependencies.modelSearchService || null
        this.#startupSource = dependencies.startupSource || null
    }

    /**
     * Initializes event wiring and first render.
     * @returns {Promise<void>}
     */
    async init() {
        this.#state.subscribe((snapshot, changedPaths) => {
            this.#recentDocuments.show(snapshot.activeDocumentId)
            this.#view.render(snapshot, changedPaths)
            this.#activity?.place?.()
            this.#activity?.follow?.(snapshot)
        })

        const fileIntake = [
            (files, chosenView) => this.#handleFiles(files, chosenView),
            this.#activity,
            (messageKey) => this.#handleParseError(this.#translate(messageKey)),
            () => this.#viewChoice.watch()
        ]
        this.#view.bindFileSelection(...fileIntake)
        this.#view.bindDrop(...fileIntake)
        this.#view.bindViewChange((viewName) => {
            this.#viewChoice.choose(viewName)
            const snapshot = this.#state.patch(
                AppControllerDocumentSelection.buildCompatibleViewPatch(
                    viewName,
                    this.#state.getSnapshot(),
                    this.#recentDocuments
                )
            )
            this.#trackViewOpened(snapshot.activeView)
            AppControllerDeepLinkState.sync(snapshot)
        })
        this.#view.bindViewIntent?.((viewName) =>
            AppControllerViewIntent.prepare(
                viewName,
                this.#state.getSnapshot(),
                this.#recentDocuments,
                this.#view
            )
        )
        this.#view.bindDocumentSelection?.((documentId) => {
            AppControllerDeepLinkState.sync(
                this.#state.patch(
                    AppControllerDocumentSelection.buildCompatibleDocumentPatch(
                        documentId,
                        this.#state.getSnapshot()
                    )
                )
            )
        })
        this.#view.bindSidebarTabSelection?.((tabName) => {
            AppControllerDeepLinkState.sync(
                this.#state.setValue('activeSidebarTab', tabName)
            )
        })
        AppControllerPcbStateHandlers.bind(this.#view, this.#state)
        AppControllerExportBindings.bind({
            state: this.#state,
            view: this.#view,
            selectedPartExportService: this.#selectedPartExportService,
            pcbAssemblyExportService: this.#pcbAssemblyExportService,
            modelSearchService: this.#modelSearchService,
            translate: (key) => this.#translate(key)
        })
        new AppControllerWorksheet().bind(this.#view, this.#state)
        this.#view.bindDrawingSheetChange?.((mode) => {
            DrawingSheetPreference.write(mode)
            this.#state.setValue('drawingSheet', mode)
        })
        this.#view.bindModelSearchPreferenceChange?.((enabled) => {
            void AppControllerModelSearchPreferenceHandler.handle(
                enabled,
                this.#state,
                this.#modelSearchService,
                {
                    activity: this.#activity,
                    onNothingFound: () =>
                        this.#view.setStatus(
                            this.#translate('status.modelSearchEmpty')
                        )
                }
            )
        })
        this.#view.bindSessionAssetsResolved?.((change) => {
            AppControllerSessionAssetHandler.handle(change, this.#state)
        })
        this.#view.bindDemoSelection?.((demoId) => this.#loadDemo(demoId))
        this.#view.bindHomeNavigation?.(() => this.#handleHomeNavigation())
        this.#view.bindGitHubOpen?.((url) => this.#loadGitHubUrl(url))
        this.#view.bindLocalOpen?.(() => {
            this.#analytics.track('local_file_open_clicked', {
                sourceType: 'local'
            })
        })
        this.#view.bindPcbStylerClick?.(() => {
            this.#analytics.track('crosslink_pcb_styler_clicked', {
                sourceType: 'crosslink'
            })
        })

        if (this.#i18n && this.#view.hasLocaleSelect()) {
            const locale = this.#i18n.getLocale()
            this.#state.setValue('locale', locale)
            this.#i18n.applyToDom(document)

            this.#view.bindLocaleChange(async (nextLocale) => {
                await this.#i18n.setLocale(nextLocale)
                this.#state.setValue('locale', nextLocale)
                this.#view.setStatus(
                    this.#i18n.translate('status.localeChanged')
                )
            })
        }

        if (this.#createWorker) this.#parser.start(this.#createWorker)

        this.#view.setStatus(this.#translate('status.ready'))
        this.#analytics.track('landing_view')
        await this.#loadStartupSource()
    }

    /**
     * Handles native file selection.
     * @param {File[]} files
     * @param {() => string} [chosenView] Reads the view chosen since the files or their folder were chosen.
     * @returns {Promise<void>}
     */
    async #handleFiles(files, chosenView = this.#viewChoice.watch()) {
        const selectedFiles = Array.isArray(files) ? files : []
        if (!selectedFiles.length) return
        const lifecycleGeneration = this.#lifecycle.capture()
        if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return

        const opening = ++this.#openings
        const snapshot = this.#state.getSnapshot()
        const sessionWasEmpty = !snapshot.documents.length
        let shouldAdoptPreferredView = sessionWasEmpty
        const nativeFiles = selectedFiles.filter((file) =>
            EcadFormatRegistry.isNativeDocument(file?.name)
        )
        const companionFiles = selectedFiles.filter((file) =>
            EcadFormatRegistry.isCompanionAsset(file?.name)
        )
        const companionAssets = companionFiles.map((file) =>
            AppControllerParserData.buildCompanionAsset(file)
        )

        if (!nativeFiles.length) {
            if (!companionFiles.length) {
                this.#handleParseError(this.#translate('status.invalidFile'))
                this.#analytics.track('local_file_loaded_error', {
                    sourceType: 'local',
                    errorBucket: 'unsupported_file'
                })
                return
            }

            this.#stageSessionAssets(companionAssets, opening)
            this.#state.patch({
                parseStatus:
                    AppControllerMessages.resolveSettledStatus(snapshot),
                statusMessage: this.#translate(
                    sessionWasEmpty
                        ? 'status.assetsWaiting'
                        : 'status.assetsAdded'
                )
            })
            return
        }

        this.#state.patch({
            parseStatus: 'loading',
            statusMessage: this.#translate('status.loading')
        })

        const progress =
            this.#activity && new ImportActivityProgress(this.#activity, true)
        const earlyDrawing = new AppControllerEarlyDrawing(this.#state, {
            adoptPreferredView: sessionWasEmpty,
            chosenView
        })
        try {
            const entries = await AppControllerLocalFileParserFiles.read(
                nativeFiles,
                companionFiles,
                progress
            )
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            const parseResult = await this.#parseEntries(entries, {
                progress,
                earlyDrawing
            })
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            // The bar moves with the next picture, so it is full together with
            // the view. A later text would cost a second layout of the page.
            progress?.complete()
            const snapshotAfterLoad = this.#applyParseResult(parseResult, {
                adoptPreferredView: shouldAdoptPreferredView,
                chosenView: chosenView(),
                companionAssets,
                opening,
                statusMessage: this.#translate('status.loaded')
            })
            shouldAdoptPreferredView = sessionWasEmpty
            this.#analytics.track('local_file_loaded_success', {
                sourceType: 'local',
                formatFamily:
                    AppControllerParserData.resolveFormatFamily(entries)
            })
            this.#trackViewOpened(snapshotAfterLoad.activeView)
            AppControllerDeepLinkState.sync(snapshotAfterLoad)
            PcbStylerLinkState.updateView(this.#view, '', 'local')
        } catch (error) {
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            earlyDrawing.cancel()
            this.#stageSessionAssets(companionAssets, opening)
            this.#handleParseError(error)
            this.#analytics.track('local_file_loaded_error', {
                sourceType: 'local',
                errorBucket: 'parse'
            })
        } finally {
            progress?.finish()
        }
    }

    /**
     * Loads a bundled demo project by id.
     * @param {string} demoId Demo id.
     * @param {{ preferredView?: string, preferredDocument?: string }} [options] Startup load hints.
     * @returns {Promise<void>}
     */
    async #loadDemo(demoId, options = {}) {
        const lifecycleGeneration = this.#lifecycle.capture()
        if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
        const chosenView = this.#viewChoice.watch()
        const demo = DemoProjectRegistry.get(demoId)
        if (!demo) {
            this.#handleParseError(this.#translate('status.unknownSample'))
            return
        }

        this.#analytics.track('sample_' + demo.id + '_clicked', {
            sourceType: 'sample',
            formatFamily: demo.formatFamily
        })
        this.#state.patch({
            parseStatus: 'loading',
            statusMessage: this.#translate('status.loadingSample')
        })

        const earlyDrawing = new AppControllerEarlyDrawing(this.#state, {
            adoptPreferredView: true,
            chosenView,
            preferredDocument: options.preferredDocument,
            preferredView: options.preferredView
        })
        try {
            const { entries, remaining } = await ProjectFileBatches.load(
                demo.files,
                options,
                (files) =>
                    Promise.all(
                        files.map((file) =>
                            this.#fetchParserEntry(file.path, file.name)
                        )
                    )
            )
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            const parseResult = await this.#parseEntries(entries, {
                earlyDrawing
            })
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            const snapshotAfterLoad = this.#applyParseResult(parseResult, {
                adoptPreferredView: true,
                chosenView: chosenView(),
                preferredDocument: String(options.preferredDocument || ''),
                preferredView: String(options.preferredView || ''),
                statusMessage: this.#translate('status.loadedSample')
            })
            this.#analytics.track('sample_loaded_success', {
                sourceType: 'sample',
                formatFamily: demo.formatFamily
            })
            this.#trackViewOpened(snapshotAfterLoad.activeView)
            AppControllerDeepLinkState.syncDemoShareUrl(
                demo.id,
                snapshotAfterLoad
            )
            PcbStylerLinkState.updateView(this.#view, '', 'local')
            if (remaining) {
                this.#scheduleDeferredEntries(
                    remaining.then((files) =>
                        ProjectFileBatches.withContext(entries, files)
                    ),
                    snapshotAfterLoad.documents.at(-1).id
                )
            }
        } catch (error) {
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            earlyDrawing.cancel()
            this.#handleParseError(error)
            this.#analytics.track('sample_loaded_error', {
                sourceType: 'sample',
                formatFamily: demo.formatFamily,
                errorBucket: 'parse'
            })
        }
    }

    /**
     * Loads a GitHub URL source.
     * @param {string} url Raw or GitHub blob URL.
     * @returns {Promise<void>}
     */
    async #loadGitHubUrl(url, options = {}) {
        await this.#loadGitHubSource(
            async () =>
                Object.assign(
                    await this.#githubSourceLoader.loadUrl(url, options),
                    {
                        shareUrl: url
                    }
                ),
            options
        )
    }

    /**
     * Loads a GitHub path source.
     * @param {string} githubPath Query path.
     * @param {string} ref Optional git ref.
     * @returns {Promise<void>}
     */
    async #loadGitHubPath(githubPath, ref, options = {}) {
        await this.#loadGitHubSource(
            () =>
                typeof this.#githubSourceLoader.loadGitHubPath === 'function'
                    ? this.#githubSourceLoader.loadGitHubPath(
                          githubPath,
                          ref,
                          options
                      )
                    : new GitHubSourceLoader({
                          fetcher: this.#fetcher
                      }).loadGitHubPath(githubPath, ref, options),
            options
        )
    }

    /**
     * Loads and parses one GitHub source descriptor.
     * @param {() => Promise<object>} loadSource Source loader.
     * @param {{ preferredDocument?: string, preferredView?: string }} [options] Load options.
     * @returns {Promise<void>}
     */
    async #loadGitHubSource(loadSource, options = {}) {
        const lifecycleGeneration = this.#lifecycle.capture()
        if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
        const chosenView = this.#viewChoice.watch()
        this.#analytics.track('github_url_open_attempted', {
            sourceType: 'github'
        })
        this.#state.patch({
            parseStatus: 'loading',
            statusMessage: this.#translate('status.loadingGithub')
        })

        const earlyDrawing = new AppControllerEarlyDrawing(this.#state, {
            adoptPreferredView: true,
            chosenView,
            preferredDocument: options.preferredDocument,
            preferredView: options.preferredView
        })
        try {
            const source = await loadSource()
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            const parsePlan = GitHubParsePlan.build(
                source.entries || [],
                String(options.preferredDocument || '')
            )
            const parseResult = await this.#parseEntries(
                parsePlan.initialEntries,
                { earlyDrawing }
            )
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            GitHubSourceModelLinker.apply(parseResult, source)
            const snapshotAfterLoad = this.#applyParseResult(parseResult, {
                adoptPreferredView: true,
                chosenView: chosenView(),
                preferredDocument: String(options.preferredDocument || ''),
                preferredView: String(options.preferredView || ''),
                statusMessage: this.#translate('status.loadedGithub')
            })

            this.#analytics.track('github_url_loaded_success', {
                sourceType: 'github',
                formatFamily: source.formatFamily
            })
            this.#trackViewOpened(snapshotAfterLoad.activeView)
            PcbStylerLinkState.updateView(
                this.#view,
                String(source.boardUrl || ''),
                'github'
            )
            AppControllerDeepLinkState.syncGitHubShareUrl(
                String(source.shareUrl || ''),
                snapshotAfterLoad
            )
            const deferredEntries =
                source.deferredSource ||
                (parsePlan.prioritized ? parsePlan.deferredEntries : null)
            if (deferredEntries) {
                if (
                    snapshotAfterLoad.activeView === '3d' &&
                    source.deferredSource
                ) {
                    void StepReaderPreload.prepare(
                        source.modelReferences,
                        this.#fetcher
                    )
                }
                this.#scheduleDeferredEntries(
                    deferredEntries,
                    snapshotAfterLoad.documents.at(-1).id,
                    source
                )
            }
        } catch (error) {
            if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
            earlyDrawing.cancel()
            this.#handleParseError(error)
            this.#analytics.track('github_url_loaded_error', {
                sourceType: 'github',
                errorBucket: AppControllerMessages.resolveErrorBucket(error)
            })
        }
    }

    /**
     * Wait for the first paint before parsing the rest of a Git or demo project.
     * Downloads can finish or fail before the parser has read the first batch.
     * @param {object[] | Promise<object>} pending Deferred parser entries or Git source.
     * @param {string} openedWith Document identifying the open project.
     * @param {object} [source] Git metadata, absent for bundled projects.
     */
    #scheduleDeferredEntries(pending, openedWith, source) {
        if (!pending?.length && typeof pending?.then !== 'function') return
        const generation = this.#lifecycle.capture()
        const result = Promise.resolve(pending)
        // A slow download should remain visible while the first view is interactive.
        // Observe errors now, but report them only after the first paint.
        if (typeof pending?.then === 'function') {
            const job = this.#activity?.start('progress.projectFiles')
            if (job) this.#projectDownloads.add(job)
            /** Ends this download unless the project has already been closed. */
            const finish = () => {
                if (this.#projectDownloads.delete(job)) job.finish()
            }
            void result.then(finish, finish)
        }

        /** @returns {boolean} Whether the project still owns the download. */
        const isOpen = () =>
            this.#lifecycle.isCurrent(generation) &&
            this.#state
                .getSnapshot()
                .documents.some(({ id }) => id === openedWith)

        /** @returns {Promise<void>} Append documents without changing the selection. */
        const runDeferredParse = async () => {
            try {
                const deferred = await result
                if (!isOpen()) return
                const entries = Array.isArray(deferred)
                    ? deferred
                    : deferred.entries
                const parsed = entries.length
                    ? await this.#parseEntries(entries)
                    : { documents: [], assets: [] }
                if (!isOpen()) return
                if (source) {
                    const metadata = Array.isArray(deferred)
                        ? source
                        : { ...source, ...deferred }
                    GitHubSourceModelLinker.apply(parsed, metadata, {
                        includeAssets: metadata.includeDeferredAssets === true
                    })
                }
                const added = GitHubParsePlan.filterNewDocuments(
                    parsed,
                    this.#state.getSnapshot().documents
                )
                this.#applyParseResult(added, {
                    allowEmptyDocuments: true,
                    openedWith,
                    preserveActiveDocument: true,
                    statusMessage: this.#translate(
                        source ? 'status.loadedGithub' : 'status.loadedSample'
                    )
                })
            } catch (error) {
                if (isOpen()) this.#handleParseError(error)
            }
        }
        if (typeof globalThis.requestIdleCallback === 'function') {
            globalThis.requestIdleCallback(runDeferredParse, { timeout: 2000 })
            return
        }
        globalThis.setTimeout?.(runDeferredParse, 250)
    }

    /** Clears download indicators as soon as the viewer closes. */
    #finishProjectDownloads() {
        for (const job of this.#projectDownloads) job.finish()
        this.#projectDownloads.clear()
    }

    /**
     * Returns the current app session to the landing page view.
     * @returns {void}
     */
    #handleHomeNavigation() {
        this.#finishProjectDownloads()
        this.#viewChoice.forget()
        this.#state.patch({
            activeView: 'schematic',
            activeSidebarTab: 'project',
            parseStatus: 'idle',
            statusMessage: this.#translate('status.ready'),
            documents: [],
            activeDocumentId: '',
            hiddenPcbLayers: {},
            hiddenPcbObjects: {},
            pcbObjectOpacities: {},
            selectedPcbComponents: {},
            selectedNets: {},
            sessionAssets: [],
            earlyDrawing: null
        })
        // The boards are gone, so nobody needs their models any more.
        this.#selectedPartExportService.dispose?.()
        this.#pcbAssemblyExportService.dispose?.()
        this.#view.clearPcbStylerLink?.()
        this.#analytics.track('landing_view')
    }

    /**
     * Loads the configured startup source, if any.
     * @returns {Promise<void>}
     */
    async #loadStartupSource() {
        const lifecycleGeneration = this.#lifecycle.capture()
        if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return
        const startupSource = this.#startupSource
        if (!startupSource) return

        const startupLoadOptions = {
            preferredDocument: String(startupSource.document || ''),
            preferredView: String(startupSource.view || '')
        }
        let loadedStartupSource = false

        if (startupSource.type === 'demo') {
            await this.#loadDemo(
                String(startupSource.id || ''),
                startupLoadOptions
            )
            loadedStartupSource = true
        }

        if (startupSource.type === 'url') {
            await this.#loadGitHubUrl(String(startupSource.url || ''), {
                ...startupLoadOptions
            })
            loadedStartupSource = true
        }

        if (startupSource.type === 'github') {
            await this.#loadGitHubPath(
                String(startupSource.path || ''),
                String(startupSource.ref || 'main'),
                startupLoadOptions
            )
            loadedStartupSource = true
        }
        if (!this.#lifecycle.isCurrent(lifecycleGeneration)) return

        if (!loadedStartupSource && startupSource.view) {
            const patch =
                AppControllerDocumentSelection.buildCompatibleViewPatch(
                    String(startupSource.view),
                    this.#state.getSnapshot()
                )
            this.#state.patch(patch)
        }

        const startupDocument = String(startupSource.document || '')
        const startupComponent = String(startupSource.component || '')
        const startupNet = String(startupSource.net || '')
        const startupPanel = String(startupSource.panel || '')
        if (!loadedStartupSource) {
            AppControllerDeepLinkState.restoreDocument(
                this.#state,
                startupDocument
            )
        }
        AppControllerDeepLinkState.restoreComponent(
            this.#state,
            startupComponent
        )
        AppControllerDeepLinkState.restoreNet(this.#state, startupNet)
        AppControllerDeepLinkState.restorePanel(this.#state, startupPanel)
        AppControllerDeepLinkState.sync(this.#state.getSnapshot())
    }

    /**
     * Fetches one static demo file as a parser entry.
     * @param {string} url File URL.
     * @param {string} fileName Parser file name.
     * @returns {Promise<{ name: string, buffer: ArrayBuffer }>}
     */
    async #fetchParserEntry(url, fileName) {
        if (typeof this.#fetcher !== 'function') {
            throw new Error(this.#translate('status.browserFetchUnavailable'))
        }

        const buffer = await DemoFileDownload.read(this.#fetcher, url, {
            httpError: (status) =>
                new Error(
                    this.#translate('status.sampleLoadHttp') + ' ' + status
                )
        })
        return { name: fileName, buffer }
    }

    /**
     * Adds companion files to the session. The next change of the state has to
     * bring the documents that they were opened with, because files without a
     * board would serve every board.
     * @param {{ name: string, relativePath: string, file: any, format: string }[]} assets Files.
     * @param {number} opening Step in which they were opened.
     * @returns {void}
     */
    #stageSessionAssets(assets, opening) {
        if (!assets.length) return
        this.#state.stage({
            sessionAssets: AppControllerParserData.mergeSessionAssets(
                this.#state.getSnapshot().sessionAssets,
                assets.map((asset) => ({ ...asset, openings: [opening] }))
            )
        })
    }

    /**
     * Applies parser assets and documents to state.
     * @param {{ documents: object[], assets: object[], diagnostics?: object[] }} parseResult Parse result.
     * @param {{ adoptPreferredView?: boolean, chosenView?: string, allowEmptyDocuments?: boolean, companionAssets?: object[], opening?: number, openedWith?: string, preserveActiveDocument?: boolean, preferredDocument?: string, preferredView?: string, statusMessage?: string }} options Further files of the step. Without `opening`, the step is that of the document `openedWith`, or a new one.
     * @returns {{ activeView: string, locale: string, parseStatus: string, statusMessage: string, documents: { id: string, documentModel: object }[], activeDocumentId: string, sessionAssets: { name: string, relativePath: string, file: any, format: string }[], activeFileName: string, documentModel: object | null }}
     */
    #applyParseResult(parseResult, options = {}) {
        const opening =
            options.opening ||
            this.#state
                .getSnapshot()
                .documents.find(({ id }) => id === options.openedWith)
                ?.opening ||
            ++this.#openings
        this.#stageSessionAssets(
            [
                ...(options.companionAssets || []),
                ...parseResult.assets.map((asset) =>
                    AppControllerParserData.buildParsedAsset(asset)
                )
            ],
            opening
        )

        if (parseResult.documents.length || !options.allowEmptyDocuments) {
            return this.#handleParsedDocuments(parseResult, {
                ...options,
                opening
            })
        }
        // A later batch without new documents still names its failed files.
        const failed = AppControllerParseStatus.failed(parseResult, this.#i18n)
        if (failed || this.#state.hasStagedChange) {
            this.#state.patch(failed || {})
        }
        return this.#state.getSnapshot()
    }

    /**
     * Parses one selected source batch.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {{ progress?: ImportActivityProgress, earlyDrawing?: AppControllerEarlyDrawing }} [load] Progress of the load, when it began before, and its first drawing.
     * @returns {Promise<{ documents: object[], assets: object[], diagnostics: object[], project: object | null }>}
     */
    async #parseEntries(entries, load = {}) {
        const { earlyDrawing } = load
        const progress =
            load.progress ||
            (this.#activity && new ImportActivityProgress(this.#activity))
        progress?.report({ key: 'progress.parsing' })
        try {
            const parseResult = await this.#parser.parse(entries, {
                progress,
                earlyDrawing
            })
            earlyDrawing?.finish(parseResult.documents)
            return parseResult
        } finally {
            if (!load.progress) progress?.finish()
        }
    }

    /**
     * Applies parsed documents to state, with the files that did not open.
     * @param {{ documents: object[], diagnostics?: object[] }} parseResult Parse result.
     * @param {{ adoptPreferredView?: boolean, chosenView?: string, opening?: number, openedWith?: string, preserveActiveDocument?: boolean, preferredDocument?: string, preferredView?: string, statusMessage?: string }} [options]
     * @returns {{ activeView: string, locale: string, parseStatus: string, statusMessage: string, documents: { id: string, documentModel: object }[], activeDocumentId: string, sessionAssets: { name: string, relativePath: string, file: any, format: string }[], activeFileName: string, documentModel: object | null }}
     */
    #handleParsedDocuments(parseResult, options = {}) {
        const parsedDocuments = (parseResult.documents || []).filter(Boolean)
        if (!parsedDocuments.length) {
            throw new Error(this.#translate('status.noDocuments'))
        }

        const snapshot = this.#state.getSnapshot()
        const appendedDocuments = parsedDocuments.map((documentModel) => ({
            id: this.#buildDocumentId(),
            documentModel,
            opening: options.opening
        }))
        const nextActiveView = AppControllerDocumentSelection.resolveLoadedView(
            parsedDocuments,
            snapshot.activeView,
            options
        )
        const nextDocuments = [...snapshot.documents, ...appendedDocuments]
        const preferredDocumentId = options.preserveActiveDocument
            ? snapshot.activeDocumentId
            : AppControllerDocumentSelection.resolveLoadedDocumentId(
                  appendedDocuments,
                  nextActiveView,
                  options
              )
        this.#recentDocuments.open(appendedDocuments, options.openedWith)
        const patch = {
            documents: nextDocuments,
            earlyDrawing: null,
            hiddenPcbLayers:
                AppControllerPcbStateHandlers.withDefaultMechanicalDrawings(
                    snapshot.hiddenPcbLayers,
                    appendedDocuments
                ),
            activeDocumentId: AppControllerDocumentSelection.resolveDocumentId(
                nextDocuments,
                nextActiveView,
                preferredDocumentId,
                this.#recentDocuments
            ),
            ...AppControllerParseStatus.loaded(options, parseResult, this.#i18n)
        }

        if (options.adoptPreferredView) {
            patch.activeView = nextActiveView
        }

        return this.#state.patch(patch)
    }

    /**
     * Applies a parse error to state.
     * @param {unknown} problem Error, or its finished text.
     */
    #handleParseError(problem) {
        const i18n = this.#i18n
        const text = AppControllerMessages.getErrorMessage(problem, i18n)
        this.#state.patch({ parseStatus: 'error', statusMessage: text })
    }

    /**
     * Emits the active view analytics event.
     * @param {string} viewName Active view.
     * @returns {void}
     */
    #trackViewOpened(viewName) {
        const normalizedView = String(viewName || '')
        if (!normalizedView) {
            return
        }

        this.#analytics.track('view_' + normalizedView + '_opened', {
            activeView: normalizedView
        })
    }

    /**
     * Returns a stable state snapshot for integration consumers.
     * @returns {{ app: string, activeView: string, locale: string, parseStatus: string, activeFileName: string }}
     */
    getPublicState() {
        return AppControllerPublicState.resolve(this.#state.getSnapshot())
    }

    /**
     * Terminates controller resources.
     * @returns {void}
     */
    dispose() {
        this.#finishProjectDownloads()
        this.#lifecycle.dispose()
        this.#parser.dispose()
    }

    /**
     * Builds one stable in-session document id.
     * @returns {string}
     */
    #buildDocumentId() {
        return 'session-document-' + this.#documentSequence++
    }

    /**
     * Translates a key via i18n if available.
     * @param {string} key
     * @returns {string}
     */
    #translate(key) {
        if (!this.#i18n) return AppControllerMessages.fallback(key)
        return this.#i18n.translate(key)
    }
}
