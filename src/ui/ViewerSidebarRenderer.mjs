import { DrawingSheetPreference } from '../core/DrawingSheetPreference.mjs'
import { UiIcon } from '../UiIcon.mjs'
import { UiText } from './UiText.mjs'
import { EcadDocumentDiagnostics } from '../core/ecad/EcadDocumentDiagnostics.mjs'
import { EcadDocumentSummary } from '../core/ecad/EcadDocumentSummary.mjs'
import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'
import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import { PcbComponentSelectionModel } from '../core/PcbComponentSelectionModel.mjs'
import { PcbObjectVisibilityModel } from '../core/PcbObjectVisibilityModel.mjs'
import { DocumentRailRenderer } from './DocumentRailRenderer.mjs'
import { KicadSheetNavigation } from './KicadSheetNavigation.mjs'
import { KicadSheetTreeRenderer } from './KicadSheetTreeRenderer.mjs'
import { ViewerSidebarComponentRenderer } from './ViewerSidebarComponentRenderer.mjs'
import { ViewerSidebarLayerRenderer } from './ViewerSidebarLayerRenderer.mjs'
import { ViewerSidebarNetRenderer } from './ViewerSidebarNetRenderer.mjs'
import { ViewerSidebarOverviewRenderer } from './ViewerSidebarOverviewRenderer.mjs'
import { ViewerSidebarGerberRenderer } from './ViewerSidebarGerberRenderer.mjs'
import { ViewerSidebarInteractionInspectorRenderer } from './ViewerSidebarInteractionInspectorRenderer.mjs'

/** @typedef {{ fileName?: string, loading?: boolean, error?: 'url' | 'load' | 'size' | 'invalid' }} WorksheetStatus */

const SIDEBAR_TABS = [
    { id: 'project', icon: 'folder', labelKey: 'sidebar.project' },
    { id: 'layers', icon: 'stack-2', labelKey: 'sidebar.layers' },
    { id: 'objects', icon: 'shape', labelKey: 'sidebar.objects' },
    { id: 'components', icon: 'cpu', labelKey: 'sidebar.components' },
    { id: 'nets', icon: 'share', labelKey: 'sidebar.nets' },
    { id: 'properties', icon: 'list-details', labelKey: 'sidebar.properties' },
    { id: 'info', icon: 'info-circle', labelKey: 'sidebar.info' },
    { id: 'model3d', icon: 'adjustments', labelKey: 'sidebar.model3d' },
    {
        id: 'preferences',
        icon: 'settings',
        labelKey: 'sidebar.preferences',
        placement: 'bottom'
    },
    { id: 'help', icon: 'help', labelKey: 'sidebar.help', placement: 'bottom' }
]

/**
 * Renders the left viewer activity sidebar and active inspector panel.
 */
export class ViewerSidebarRenderer {
    /**
     * Renders the full sidebar for one app snapshot.
     * @param {{ activeSidebarTab?: string, activeView?: string, drawingSheet?: string, externalWorksheet?: WorksheetStatus | null, activeDocumentId?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, hiddenPcbObjects?: { [documentId: string]: string[] }, documents?: { id: string, documentModel: any }[], sessionAssets?: any[], documentModel?: any, gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string } } }} snapshot Viewer snapshot.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static render(snapshot, translate = null) {
        const t = UiText.createTranslator(translate)
        const activeTab = ViewerSidebarRenderer.#normalizeTab(
            snapshot?.activeSidebarTab
        )
        const documentModel = snapshot?.documentModel || null

        return (
            '<div class="viewer-sidebar" data-active-sidebar-tab="' +
            ViewerSidebarRenderer.#escapeHtml(activeTab) +
            '" data-active-document-id="' +
            ViewerSidebarRenderer.#escapeHtml(
                String(snapshot?.activeDocumentId || '')
            ) +
            '">' +
            ViewerSidebarRenderer.#renderTabs(activeTab, documentModel, t) +
            '<section class="viewer-sidebar__panel" aria-live="polite">' +
            ViewerSidebarRenderer.#renderPanel(snapshot || {}, activeTab, t) +
            '</section></div>'
        )
    }

    /**
     * Renders the compact control used while the sidebar is hidden.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {string}
     */
    static renderCollapsedToggle(translate = null) {
        const t = UiText.createTranslator(translate)
        const label = t('sidebar.show')

        return (
            '<button class="viewer-sidebar__expand" type="button" data-sidebar-expand="true" data-focus-key="sidebar-visibility" title="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '" aria-label="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '">' +
            UiIcon.render(
                'layout-sidebar-left-expand',
                'icon viewer-sidebar__hide-icon'
            ) +
            '<span class="sr-only">' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '</span></button>'
        )
    }

    /**
     * Renders the activity buttons.
     * @param {string} activeTab Active tab id.
     * @param {any} documentModel Active document model.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderTabs(activeTab, documentModel, translate) {
        const topTabs = SIDEBAR_TABS.filter((tab) => tab.placement !== 'bottom')
        const bottomTabs = SIDEBAR_TABS.filter(
            (tab) => tab.placement === 'bottom'
        )

        return (
            '<nav class="viewer-sidebar__tabs" role="tablist" aria-label="' +
            ViewerSidebarRenderer.#escapeHtml(translate('sidebar.aria')) +
            '">' +
            '<div class="viewer-sidebar__tab-group">' +
            topTabs
                .map((tab) =>
                    ViewerSidebarRenderer.#renderTabButton(
                        tab,
                        activeTab,
                        documentModel,
                        translate
                    )
                )
                .join('') +
            '</div><div class="viewer-sidebar__tab-group viewer-sidebar__tab-group--bottom">' +
            bottomTabs
                .map((tab) =>
                    ViewerSidebarRenderer.#renderTabButton(
                        tab,
                        activeTab,
                        documentModel,
                        translate
                    )
                )
                .join('') +
            '</div></nav>'
        )
    }

    /**
     * Renders one sidebar tab button.
     * @param {{ id: string, icon: string, labelKey: string }} tab Tab metadata.
     * @param {string} activeTab Active tab id.
     * @param {any} documentModel Active document model.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderTabButton(tab, activeTab, documentModel, translate) {
        const selected = tab.id === activeTab
        const label =
            tab.id === 'components'
                ? ViewerSidebarComponentRenderer.panelTitle(
                      documentModel,
                      translate
                  )
                : translate(tab.labelKey)

        return (
            '<button class="viewer-sidebar__tab' +
            (selected ? ' is-active' : '') +
            '" type="button" role="tab" data-sidebar-tab="' +
            ViewerSidebarRenderer.#escapeHtml(tab.id) +
            '" aria-selected="' +
            (selected ? 'true' : 'false') +
            '" title="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '" aria-label="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '">' +
            UiIcon.render(tab.icon, 'icon viewer-sidebar__icon') +
            '<span class="sr-only">' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '</span></button>'
        )
    }

    /**
     * Renders the active sidebar panel.
     * @param {{ activeView?: string, drawingSheet?: string, externalWorksheet?: WorksheetStatus | null, activeDocumentId?: string, hiddenPcbLayers?: { [documentId: string]: string[] }, hiddenPcbObjects?: { [documentId: string]: string[] }, documents?: { id: string, documentModel: any }[], sessionAssets?: any[], documentModel?: any, gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string } } }} snapshot Viewer snapshot.
     * @param {string} activeTab Active tab id.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderPanel(snapshot, activeTab, translate) {
        const panelMarkup = (() => {
            if (activeTab === 'project') {
                return ViewerSidebarRenderer.#renderProjectPanel(
                    snapshot,
                    translate
                )
            }

            if (activeTab === 'layers') {
                return ViewerSidebarLayerRenderer.render(snapshot, translate)
            }

            if (activeTab === 'objects') {
                return ViewerSidebarRenderer.#renderObjectsPanel(
                    snapshot,
                    translate
                )
            }

            if (activeTab === 'components') {
                return ViewerSidebarComponentRenderer.render(
                    snapshot,
                    translate
                )
            }

            if (activeTab === 'nets') {
                return ViewerSidebarNetRenderer.render(snapshot, translate)
            }

            if (activeTab === 'properties') {
                return ViewerSidebarRenderer.#renderPropertiesPanel(
                    snapshot.documentModel,
                    translate
                )
            }

            if (activeTab === 'model3d') {
                return ViewerSidebarRenderer.#renderModel3dPanel(
                    snapshot,
                    translate
                )
            }

            if (activeTab === 'preferences') {
                return ViewerSidebarRenderer.#renderPreferencesPanel(
                    snapshot,
                    translate
                )
            }

            if (activeTab === 'help') {
                return ViewerSidebarRenderer.#renderHelpPanel(translate)
            }

            return ViewerSidebarRenderer.#renderInfoPanel(snapshot, translate)
        })()
        return ViewerSidebarRenderer.#attachCollapseControl(
            panelMarkup +
                ViewerSidebarInteractionInspectorRenderer.render(
                    snapshot,
                    translate
                ),
            translate
        )
    }

    /**
     * Renders the project document list.
     * @param {{ activeView?: string, activeDocumentId?: string, documents?: { id: string, documentModel: any }[], sessionAssets?: any[], gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string } } }} snapshot Viewer snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderProjectPanel(snapshot, translate) {
        const documents = Array.isArray(snapshot.documents)
            ? snapshot.documents
            : []
        const assets = Array.isArray(snapshot.sessionAssets)
            ? snapshot.sessionAssets
            : []
        const activeView = String(snapshot.activeView || '')
        const visibleDocuments = activeView
            ? DocumentRailRenderer.filterDocumentsForView(documents, activeView)
            : documents

        return (
            ViewerSidebarRenderer.#renderDocumentListSection(
                visibleDocuments,
                snapshot.activeDocumentId,
                translate,
                snapshot
            ) + ViewerSidebarRenderer.#renderAssetList(assets, translate)
        )
    }

    /**
     * Renders the open document selection panel.
     * @param {{ id: string, documentModel: any }[]} documents Session documents.
     * @param {string | undefined} activeDocumentId Active document id.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {{ activeView?: string, gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string } } }} snapshot Viewer snapshot.
     * @returns {string}
     */
    static #renderDocumentListSection(
        documents,
        activeDocumentId,
        translate,
        snapshot
    ) {
        const roots =
            snapshot.activeView === 'schematic' && documents.length > 1
                ? (snapshot.sheetTree ??
                  KicadSheetNavigation.tree(snapshot, documents))
                : []
        const rows = roots.some((node) => node.children.length)
            ? KicadSheetTreeRenderer.render(roots, translate)
            : documents
                  .map((entry) =>
                      ViewerSidebarRenderer.#renderDocumentEntry(
                          entry,
                          activeDocumentId,
                          translate,
                          snapshot
                      )
                  )
                  .join('')

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.openDocuments')
            ) +
            '<div class="viewer-sidebar__list viewer-sidebar__list--documents">' +
            (rows ||
                ViewerSidebarRenderer.#renderEmpty(
                    translate('sidebar.noDocuments')
                )) +
            '</div>'
        )
    }

    /**
     * Renders one document row and its active nested controls.
     * @param {{ id: string, documentModel: any }} entry Document entry.
     * @param {string | undefined} activeDocumentId Active document id.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {{ activeView?: string, gerberRenderSelections?: { [documentId: string]: { renderMode?: string, layerId?: string } } }} snapshot Viewer snapshot.
     * @returns {string}
     */
    static #renderDocumentEntry(entry, activeDocumentId, translate, snapshot) {
        return (
            ViewerSidebarRenderer.#renderDocumentButton(
                entry,
                activeDocumentId,
                translate
            ) +
            ViewerSidebarGerberRenderer.renderFileRows(
                entry,
                activeDocumentId,
                snapshot,
                translate
            )
        )
    }

    /**
     * Renders one selectable document row.
     * @param {{ id: string, documentModel: any }} entry Document entry.
     * @param {string | undefined} activeDocumentId Active document id.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderDocumentButton(entry, activeDocumentId, translate) {
        const documentModel = entry.documentModel || {}
        const selected = entry.id === activeDocumentId
        const summary = EcadDocumentSummary.resolve(documentModel)
        const title =
            summary.fileName || summary.title || translate('summary.document')

        return (
            '<button class="viewer-sidebar__row viewer-sidebar__row--button' +
            (selected ? ' is-active' : '') +
            '" type="button" data-document-id="' +
            ViewerSidebarRenderer.#escapeHtml(entry.id) +
            '" aria-pressed="' +
            (selected ? 'true' : 'false') +
            '">' +
            '<strong>' +
            ViewerSidebarRenderer.#escapeHtml(title) +
            '</strong><span>' +
            ViewerSidebarRenderer.#escapeHtml(
                ViewerSidebarRenderer.#formatDocumentKind(
                    documentModel,
                    translate
                )
            ) +
            '</span></button>'
        )
    }

    /**
     * Renders companion assets for the current session.
     * @param {any[]} assets Session assets.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderAssetList(assets, translate) {
        if (!assets.length) {
            return ''
        }

        return (
            '<div class="viewer-sidebar__section"><h4>' +
            ViewerSidebarRenderer.#escapeHtml(translate('sidebar.assets')) +
            '</h4><div class="viewer-sidebar__list">' +
            assets
                .map(
                    (asset) =>
                        // Files of different folders may share a name.
                        '<span class="viewer-sidebar__row" title="' +
                        ViewerSidebarRenderer.#escapeHtml(
                            asset?.relativePath || asset?.name || ''
                        ) +
                        '"><strong>' +
                        ViewerSidebarRenderer.#escapeHtml(
                            asset?.name || asset?.relativePath || ''
                        ) +
                        '</strong><span>' +
                        ViewerSidebarRenderer.#escapeHtml(
                            asset?.format || translate('sidebar.asset')
                        ) +
                        '</span></span>'
                )
                .join('') +
            '</div></div>'
        )
    }

    /**
     * Renders object category controls.
     * @param {{ activeDocumentId?: string, hiddenPcbObjects?: { [documentId: string]: string[] }, pcbObjectOpacities?: { [documentId: string]: { [objectKey: string]: number } }, documentModel?: any }} snapshot Viewer snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderObjectsPanel(snapshot, translate) {
        const documentModel = snapshot?.documentModel
        if (EcadDocumentType.isPcb(documentModel)) {
            const documentId = String(snapshot?.activeDocumentId || '')
            const categories =
                PcbObjectVisibilityModel.resolveObjectCategories()

            return (
                ViewerSidebarRenderer.#renderPanelHeader(
                    translate('sidebar.objects')
                ) +
                '<div class="viewer-sidebar__list viewer-sidebar__list--objects">' +
                categories
                    .map((category) =>
                        ViewerSidebarRenderer.#renderObjectVisibilityRow(
                            category,
                            documentId,
                            snapshot?.hiddenPcbObjects || {},
                            snapshot?.pcbObjectOpacities || {},
                            translate
                        )
                    )
                    .join('') +
                '</div>'
            )
        }

        const summary = EcadDocumentSummary.resolve(documentModel)
        const rows = [
            ['summary.lineSegments', summary.lineSegmentCount],
            ['sidebar.objectTexts', summary.textCount],
            ['sidebar.objectPins', summary.pinCount]
        ].filter((row) => Number(row[1]) > 0)

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.objects')
            ) +
            (rows.length
                ? ViewerSidebarRenderer.#renderKeyValueRows(rows, translate)
                : ViewerSidebarRenderer.#renderEmpty(
                      translate('sidebar.noObjects')
                  ))
        )
    }

    /**
     * Renders one PCB object opacity row.
     * @param {{ key: string, labelKey: string }} category Object category metadata.
     * @param {string} documentId Active document id.
     * @param {{ [documentId: string]: string[] }} hiddenPcbObjects Hidden object map.
     * @param {{ [documentId: string]: { [objectKey: string]: number } }} pcbObjectOpacities Opacity map.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderObjectVisibilityRow(
        category,
        documentId,
        hiddenPcbObjects,
        pcbObjectOpacities,
        translate
    ) {
        const opacity = PcbObjectVisibilityModel.isObjectHidden(
            hiddenPcbObjects,
            documentId,
            category.key
        )
            ? 0
            : PcbObjectVisibilityModel.resolveObjectOpacity(
                  pcbObjectOpacities,
                  documentId,
                  category.key
              )
        const label = translate(category.labelKey)

        return (
            '<label class="viewer-sidebar__row viewer-sidebar__row--object">' +
            '<strong>' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '</strong><span class="viewer-sidebar__object-slider"><input class="viewer-sidebar__object-opacity" type="range" min="0" max="100" step="5" data-pcb-object-opacity-key="' +
            ViewerSidebarRenderer.#escapeHtml(category.key) +
            '" data-document-id="' +
            ViewerSidebarRenderer.#escapeHtml(documentId) +
            '" value="' +
            ViewerSidebarRenderer.#escapeHtml(opacity) +
            '"><span class="viewer-sidebar__object-opacity-value" aria-hidden="true">' +
            ViewerSidebarRenderer.#escapeHtml(opacity) +
            '%</span></span></label>'
        )
    }

    /**
     * Renders document-level properties.
     * @param {any} documentModel Active document model.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderPropertiesPanel(documentModel, translate) {
        const summary = EcadDocumentSummary.resolve(documentModel)
        const rows = [
            ['sidebar.propertyFile', summary.fileName],
            [
                'sidebar.propertyType',
                ViewerSidebarRenderer.#formatDocumentKind(
                    documentModel,
                    translate
                )
            ],
            ['summary.components', summary.componentCount],
            ['summary.layers', summary.layerCount],
            ['sidebar.objectTracks', summary.trackCount],
            ['sidebar.objectVias', summary.viaCount],
            [
                'view.diagnostics',
                EcadDocumentDiagnostics.resolve(documentModel).length
            ]
        ].filter((row) => row[1] !== undefined && row[1] !== '')

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.properties')
            ) + ViewerSidebarRenderer.#renderKeyValueRows(rows, translate)
        )
    }

    /**
     * Renders document info rows.
     * @param {{ activeView?: string, documentModel?: any }} snapshot Viewer snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderInfoPanel(snapshot, translate) {
        const documentModel = snapshot?.documentModel || null
        if (
            EcadDocumentType.isPcb(documentModel) ||
            EcadDocumentType.isSchematic(documentModel)
        ) {
            return ViewerSidebarOverviewRenderer.render(
                documentModel,
                translate,
                {
                    showModelZipExport: snapshot?.activeView === '3d',
                    documentId: snapshot?.activeDocumentId || ''
                }
            )
        }

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.info')
            ) +
            ViewerSidebarRenderer.#renderEmpty(translate('sidebar.noDocument'))
        )
    }

    /**
     * Renders available preferences.
     * @param {{ activeView?: string, documentModel?: object, drawingSheet?: string, externalWorksheet?: WorksheetStatus | null }} snapshot Viewer snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderPreferencesPanel(snapshot, translate) {
        const selected = DrawingSheetPreference.normalize(snapshot.drawingSheet)
        const model = snapshot.documentModel
        const hasTemplateChoice =
            snapshot.activeView === 'schematic' &&
            EcadFormatRegistry.sourceFormatForDocument(model) === 'kicad' &&
            EcadDocumentType.isSchematic(model) &&
            !EcadDocumentType.isLibrary(model)
        const worksheet = hasTemplateChoice ? snapshot.externalWorksheet : null
        const hint =
            worksheet?.fileName && selected !== 'empty'
                ? 'drawingSheet.externalHint'
                : 'drawingSheet.' + selected + 'Hint'
        const options = DrawingSheetPreference.modes
            .map(
                (mode) =>
                    '<option value="' +
                    mode +
                    '"' +
                    (mode === selected ? ' selected' : '') +
                    '>' +
                    ViewerSidebarRenderer.#escapeHtml(
                        translate('drawingSheet.' + mode)
                    ) +
                    '</option>'
            )
            .join('')
        const rows = [
            [
                'sidebar.preferenceTheme',
                translate('sidebar.preferenceThemeValue')
            ],
            [
                'sidebar.preferenceDensity',
                translate('sidebar.preferenceDensityValue')
            ],
            [
                'sidebar.preferenceSwatches',
                translate('sidebar.preferenceSwatchesValue')
            ]
        ]

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.preferences')
            ) +
            '<div class="viewer-sidebar__drawing-sheet">' +
            '<label for="drawing-sheet-mode">' +
            ViewerSidebarRenderer.#escapeHtml(translate('drawingSheet.label')) +
            '</label>' +
            '<select id="drawing-sheet-mode" data-drawing-sheet aria-describedby="drawing-sheet-hint">' +
            options +
            '</select><p id="drawing-sheet-hint">' +
            ViewerSidebarRenderer.#escapeHtml(translate(hint)) +
            '</p>' +
            (hasTemplateChoice
                ? ViewerSidebarRenderer.#renderWorksheet(worksheet, translate)
                : '') +
            '</div>' +
            ViewerSidebarRenderer.#renderKeyValueRows(rows, translate)
        )
    }

    /**
     * Offers a project override for KiCad. Only the visitor can supply a URL.
     * @param {WorksheetStatus | null | undefined} status Project choice and load state.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderWorksheet(status, translate) {
        /**
         * @param {string} key Localized control text.
         * @returns {string} Escaped label.
         */
        const label = (key) => ViewerSidebarRenderer.#escapeHtml(translate(key))
        const error = status?.error
        const issue = ['url', 'invalid', 'size'].includes(error)
            ? error
            : 'load'
        const current = status?.fileName
            ? '<bdi data-worksheet-name>' +
              ViewerSidebarRenderer.#escapeHtml(status.fileName) +
              '</bdi><button type="button" data-worksheet-reset>' +
              label('worksheet.reset') +
              '</button>'
            : ''
        return (
            '<fieldset class="viewer-sidebar__worksheet"' +
            (status?.loading ? ' disabled' : '') +
            '><legend>' +
            label('worksheet.title') +
            '</legend>' +
            current +
            '<input type="file" accept=".kicad_wks" data-worksheet-file hidden>' +
            '<button type="button" data-worksheet-open>' +
            UiIcon.render('folder', 'icon', 17) +
            label('worksheet.open') +
            '</button>' +
            '<label for="worksheet-url">' +
            label('worksheet.url') +
            '</label><div class="viewer-sidebar__worksheet-url">' +
            '<input id="worksheet-url" data-worksheet-url type="url" required pattern="[Hh][Tt][Tt][Pp][Ss]://.+" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="https://…">' +
            '<button type="button" data-worksheet-load>' +
            label('worksheet.load') +
            '</button></div></fieldset>' +
            (status?.loading
                ? '<p role="status">' + label('worksheet.loading') + '</p>'
                : error
                  ? '<p role="alert">' +
                    label('worksheet.' + issue + 'Error') +
                    '</p>'
                  : '')
        )
    }

    /**
     * Renders compact help content.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderHelpPanel(translate) {
        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.help')
            ) +
            '<div class="viewer-sidebar__list">' +
            ['sidebar.helpOpen', 'sidebar.helpSwitch', 'sidebar.helpInspect']
                .map(
                    (key) =>
                        '<span class="viewer-sidebar__row"><strong>' +
                        ViewerSidebarRenderer.#escapeHtml(translate(key)) +
                        '</strong></span>'
                )
                .join('') +
            '</div>'
        )
    }

    /**
     * Renders the app-owned 3D model adjustment host.
     * @param {{ activeView?: string, activeDocumentId?: string, documentModel?: object, selectedPcbComponents?: { [documentId: string]: string } }} snapshot Viewer snapshot.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderModel3dPanel(snapshot, translate) {
        const documentId = String(snapshot?.activeDocumentId || '')
        const selectedComponent = PcbComponentSelectionModel.resolveSelectedKey(
            snapshot?.selectedPcbComponents || {},
            documentId
        )
        const emptyMessage =
            snapshot?.activeView === '3d'
                ? translate('sidebar.model3dEmpty')
                : translate('sidebar.model3dOpen3d')

        return (
            ViewerSidebarRenderer.#renderPanelHeader(
                translate('sidebar.model3d')
            ) +
            (selectedComponent
                ? '<div class="viewer-sidebar__model-summary"><span>' +
                  ViewerSidebarRenderer.#escapeHtml(
                      translate('sidebar.model3dSelected')
                  ) +
                  '</span><strong>' +
                  ViewerSidebarRenderer.#escapeHtml(
                      PcbComponentSelectionModel.resolveReference(
                          snapshot?.documentModel,
                          selectedComponent
                      )
                  ) +
                  '</strong></div>'
                : '') +
            '<div class="viewer-sidebar__scene3d-adjustments" data-scene-3d-adjustment-host>' +
            (selectedComponent
                ? ''
                : ViewerSidebarRenderer.#renderEmpty(emptyMessage)) +
            '</div>' +
            (selectedComponent
                ? ViewerSidebarRenderer.#renderSelectedPartExportSection(
                      documentId,
                      selectedComponent,
                      translate
                  )
                : '')
        )
    }

    /**
     * Renders selected-part export actions for the 3D model sidebar.
     * @param {string} documentId Active document id.
     * @param {string} selectedComponent Selected component key.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderSelectedPartExportSection(
        documentId,
        selectedComponent,
        translate
    ) {
        const formats = [
            ['kicad', translate('sidebar.model3dExportKicad')],
            ['altium', translate('sidebar.model3dExportAltium')],
            ['circuitjson', translate('sidebar.model3dExportCircuitJson')]
        ]

        return (
            '<section class="viewer-sidebar__model-export" aria-label="' +
            ViewerSidebarRenderer.#escapeHtml(
                translate('sidebar.model3dExport')
            ) +
            '"><h4>' +
            ViewerSidebarRenderer.#escapeHtml(
                translate('sidebar.model3dExport')
            ) +
            '</h4><div class="viewer-sidebar__model-export-actions">' +
            formats
                .map(
                    ([format, label]) =>
                        '<button class="viewer-sidebar__model-export-button" type="button" data-document-id="' +
                        ViewerSidebarRenderer.#escapeHtml(documentId) +
                        '" data-pcb-component-key="' +
                        ViewerSidebarRenderer.#escapeHtml(selectedComponent) +
                        '" data-selected-part-export-format="' +
                        ViewerSidebarRenderer.#escapeHtml(format) +
                        '">' +
                        UiIcon.render(
                            'download',
                            'icon viewer-sidebar__model-export-icon',
                            16
                        ) +
                        '<span class="viewer-sidebar__model-export-label">' +
                        ViewerSidebarRenderer.#escapeHtml(label) +
                        '</span>' +
                        '</button>'
                )
                .join('') +
            '</div></section>'
        )
    }

    /**
     * Renders a panel heading.
     * @param {string} title Panel title.
     * @returns {string}
     */
    static #renderPanelHeader(title) {
        return (
            '<header class="viewer-sidebar__panel-header"><h3>' +
            ViewerSidebarRenderer.#escapeHtml(title) +
            '</h3></header>'
        )
    }

    /**
     * Adds the shared hide control to the first panel heading.
     * @param {string} panelMarkup Active panel HTML.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #attachCollapseControl(panelMarkup, translate) {
        const markup = String(panelMarkup || '')
        const headerEnd = '</h3></header>'
        const button = ViewerSidebarRenderer.#renderCollapseButton(translate)

        return markup.includes(headerEnd)
            ? markup.replace(headerEnd, '</h3>' + button + '</header>')
            : button + markup
    }

    /**
     * Renders the sidebar hide button.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderCollapseButton(translate) {
        const label = translate('sidebar.hide')

        return (
            '<button class="viewer-sidebar__collapse" type="button" data-sidebar-collapse="true" data-focus-key="sidebar-visibility" title="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '" aria-label="' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '">' +
            UiIcon.render(
                'layout-sidebar-left-collapse',
                'icon viewer-sidebar__hide-icon'
            ) +
            '<span class="sr-only">' +
            ViewerSidebarRenderer.#escapeHtml(label) +
            '</span></button>'
        )
    }

    /**
     * Renders key/value rows.
     * @param {[string, any][]} rows Label/value tuples.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderKeyValueRows(rows, translate) {
        return (
            '<table class="viewer-sidebar__table"><tbody>' +
            rows
                .map(
                    ([labelKey, value]) =>
                        '<tr><th>' +
                        ViewerSidebarRenderer.#escapeHtml(translate(labelKey)) +
                        '</th><td>' +
                        ViewerSidebarRenderer.#escapeHtml(String(value)) +
                        '</td></tr>'
                )
                .join('') +
            '</tbody></table>'
        )
    }

    /**
     * Renders an empty panel message.
     * @param {string} message Empty message.
     * @returns {string}
     */
    static #renderEmpty(message) {
        return (
            '<p class="viewer-sidebar__empty">' +
            ViewerSidebarRenderer.#escapeHtml(message) +
            '</p>'
        )
    }

    /**
     * Formats one document type label.
     * @param {any} documentModel Active document model.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #formatDocumentKind(documentModel, translate) {
        if (EcadDocumentType.isPcb(documentModel)) {
            return translate('view.pcb')
        }

        if (EcadDocumentType.isSchematic(documentModel)) {
            return translate('view.schematic')
        }

        const kind = EcadDocumentType.kind(documentModel)
        return kind === 'document'
            ? translate('summary.document')
            : String(kind)
    }

    /**
     * Normalizes sidebar tab ids.
     * @param {any} value Raw tab id.
     * @returns {string}
     */
    static #normalizeTab(value) {
        const normalized = String(value || 'info')
        return SIDEBAR_TABS.some((tab) => tab.id === normalized)
            ? normalized
            : 'info'
    }

    /**
     * Escapes text for safe HTML insertion.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
