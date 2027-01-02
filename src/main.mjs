import { InterfaceSoundEvents } from './ui/InterfaceSoundEvents.mjs'
import { SoundControl } from './ui/SoundControl.mjs'
import { SoundPlayer } from './ui/SoundPlayer.mjs'
import { DrawingSheetPreference } from './core/DrawingSheetPreference.mjs'
import { LoadActivityIndicator } from './ui/LoadActivityIndicator.mjs'
import { AppController } from './AppController.mjs'
import { AnalyticsTrackerLoader } from './AnalyticsTrackerLoader.mjs'
import { AnalyticsConsent } from './AnalyticsConsent.mjs'
import { HeroPreviewDemoLoader } from './HeroPreviewDemoLoader.mjs'
import { AppMetaLoader } from './AppMetaLoader.mjs'
import { AppRuntimeVersion } from './AppRuntimeVersion.mjs'
import { AppVersionWatcher } from './AppVersionWatcher.mjs'
import { BrowserAddress } from './BrowserAddress.mjs'
import { AppState } from './core/AppState.mjs'
import { EcadModelSearchPreference } from './core/ecad/EcadModelSearchPreference.mjs'
import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { WebMcpFeedback } from './core/webmcp/WebMcpFeedback.mjs'
import { WebMcpAdapter } from './core/webmcp/WebMcpAdapter.mjs'
import { WebMcpRuntimeLoader } from './core/webmcp/WebMcpRuntimeLoader.mjs'
import { Scene3dControllerFactory } from './Scene3dControllerFactory.mjs'
import { AppUpdateNoticeController } from './ui/AppUpdateNoticeController.mjs'
import { AppView } from './ui/AppView.mjs'
import { Scene3dControlsToggleController } from './ui/Scene3dControlsToggleController.mjs'
import { ViewerFullscreenController } from './ui/ViewerFullscreenController.mjs'
import { ViewerSidebarResizeController } from './ui/ViewerSidebarResizeController.mjs'
import { I18nService } from './I18n.mjs'
import { PrivacySafeAnalytics } from './PrivacySafeAnalytics.mjs'
import { GitProjectStartup } from './GitProjectStartup.mjs'
import { StartupSourceResolver } from './StartupSourceResolver.mjs'
import { ViewDeepLinkState } from './ViewDeepLinkState.mjs'
import { WorkerUrlBuilder } from './WorkerUrlBuilder.mjs'

/**
 * App bootstrap.
 */
async function bootstrap() {
    const loadedVersion = AppRuntimeVersion.readLoadedVersion(import.meta.url)
    const i18n = await I18nService.createFromBrowserStorage()
    const state = new AppState({
        locale: i18n ? i18n.getLocale() : 'en',
        activeView: 'schematic',
        drawingSheet: DrawingSheetPreference.read(),
        activeSidebarTab: ViewDeepLinkState.resolvePanel(window.location.href),
        autoSearchMissingModels: EcadModelSearchPreference.read(
            resolveBrowserStorage()
        ),
        parseStatus: 'idle',
        statusMessage: i18n
            ? i18n.translate('status.ready')
            : 'Drop .PcbDoc, .SchDoc, .kicad_pcb, Gerber/Excellon files, ZIP archives, or KiCad project files here. Files are processed locally in your browser.'
    })

    const parserWorkerUrl = WorkerUrlBuilder.buildParserWorkerUrl(
        import.meta.url,
        Date.now()
    )
    const modelSearchService =
        Scene3dControllerFactory.createModelSearchService()
    const player = new SoundPlayer(document)
    const onLoadingChange = (source, visible, fraction) =>
        player.setLoading(source, visible, fraction)
    const activity = new LoadActivityIndicator(
        document.querySelector('#loadActivity'),
        (key) => i18n.translate(key),
        undefined,
        (visible, fraction) => onLoadingChange('activity', visible, fraction)
    )
    state.subscribe((snapshot) =>
        activity.setFallback(
            snapshot.parseStatus === 'loading' ? snapshot.statusMessage : ''
        )
    )
    new SoundControl(document, { storage: resolveBrowserStorage(), player })
    const soundEvents = new InterfaceSoundEvents(document, state, player)
    const view = new AppView(document, {
        onLoadingChange,
        onStatus: (notice) => soundEvents.notify(notice),
        createScene3dController: Scene3dControllerFactory.create(
            import.meta.url,
            () => Date.now(),
            { modelSearchService, activity }
        ),
        translate: (key) => i18n.translate(key)
    })
    const fullscreen = new ViewerFullscreenController(document, {
        translate: (key) => i18n.translate(key)
    })
    state.subscribe((snapshot) => fullscreen.render(snapshot))
    new ViewerSidebarResizeController(document, {
        storage: resolveBrowserStorage()
    })
    new Scene3dControlsToggleController(document, {
        storage: resolveBrowserStorage()
    })
    view.setVersion(loadedVersion)
    const startupSource = StartupSourceResolver.resolve(window.location.href)
    const projectRequest = GitProjectStartup.take(window.location.href)
    if (startupSource && projectRequest)
        startupSource.projectRequest = projectRequest
    const consent = new AnalyticsConsent({
        documentObject: document,
        windowObject: window,
        onGrant: () => {
            if (window.AnalyticsTracker?.start) {
                window.AnalyticsTracker.start()
                analytics.syncContext()
                return
            }
            AnalyticsTrackerLoader.loadBrowserTracker(
                document,
                window.location,
                {
                    consentGranted: true,
                    onLoad: () => {
                        if (consent.granted) analytics.syncContext()
                        else window.AnalyticsTracker?.stop?.()
                    }
                }
            )
        }
    })
    const analytics = new PrivacySafeAnalytics({
        isEnabled: () => consent.granted
    })
    const controller = new AppController({
        state,
        view,
        i18n,
        workerFactory: () => new Worker(parserWorkerUrl, { type: 'module' }),
        modelSearchService,
        startupSource,
        activity,
        analytics
    })
    const webMcpAdapter = new WebMcpAdapter({
        getSnapshot: () => state.getSnapshot(),
        analytics,
        appVersion: loadedVersion,
        feedback: new WebMcpFeedback({ appVersion: loadedVersion })
    })

    await controller.init()
    // The board is the picture of the start page, so it goes ahead of the
    // services below. An opening project still takes precedence.
    HeroPreviewDemoLoader.schedule(view, { state })
    state.subscribe((snapshot) => {
        const renderStatistics = view.getRenderStatistics()
        analytics.setContext({
            appVersion: loadedVersion,
            runtimePhase: snapshot.parseStatus,
            formatFamily: EcadFormatRegistry.sourceFormatForDocument(
                snapshot.documentModel
            ),
            activeView: snapshot.activeView,
            documentCount: snapshot.documents.length,
            traceComputations: renderStatistics.computations,
            traceDependencies: renderStatistics.dependencies,
            traceReaderEdges: renderStatistics.readerEdges
        })
    })
    consent.initialize()
    const webMcpRuntime = await WebMcpRuntimeLoader.initialize()
    await webMcpAdapter.initialize(webMcpRuntime)

    const updateNotice = new AppUpdateNoticeController(document, () =>
        player.play('notice')
    )
    const versionWatcher = new AppVersionWatcher(loadedVersion, {
        loadServerVersion: () => AppMetaLoader.loadVersion(),
        getSnapshot: () => state.getSnapshot(),
        showVersion: (version) => view.setVersion(version),
        showRefreshing: () =>
            view.setStatus(i18n.translate('status.refreshing')),
        showUpdate: (isAvailable) => updateNotice.setAvailable(isAvailable),
        getPageUrl: () => BrowserAddress.read(window),
        openPage: (url) => window.location.replace(url)
    })
    updateNotice.bindReload(() => versionWatcher.reload())
    await versionWatcher.start(window, document)
}

/**
 * Resolves browser local storage when available.
 * @returns {Storage | null}
 */
const resolveBrowserStorage = () => {
    try {
        return window.localStorage || null
    } catch (_error) {
        return null
    }
}

bootstrap().catch((error) => {
    console.error('App bootstrap failed:', error)
})
