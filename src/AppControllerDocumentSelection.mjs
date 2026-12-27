import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { KicadSheetPath } from './KicadSheetPath.mjs'
import { AppControllerRecentDocuments } from './AppControllerRecentDocuments.mjs'
import { DocumentViewCompatibility } from './DocumentViewCompatibility.mjs'
import { DocumentPreferredViewResolver } from './DocumentPreferredViewResolver.mjs'
import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { EcadDocumentType } from './core/ecad/EcadDocumentType.mjs'
import { PcbComponentSelectionModel } from './core/PcbComponentSelectionModel.mjs'

/**
 * Resolves active view/document choices for controller state updates.
 */
export class AppControllerDocumentSelection {
    /**
     * Resolves the view that is shown after a successful load. A view the user
     * chose while the load ran comes first, if a loaded document has it, then
     * the view an opened link asks for, then the one that fits the documents.
     * @param {object[]} documents Newly parsed documents.
     * @param {string} activeView View shown so far.
     * @param {{ adoptPreferredView?: boolean, chosenView?: string, preferredView?: string }} options Load options.
     * @returns {string}
     */
    static resolveLoadedView(documents, activeView, options) {
        if (!options.adoptPreferredView) return activeView

        const chosenView = String(options.chosenView || '')
        const isChosenViewLoaded = documents.some((documentModel) =>
            DocumentViewCompatibility.supportsView(documentModel, chosenView)
        )
        if (isChosenViewLoaded) return chosenView

        return (
            String(options.preferredView || '') ||
            DocumentPreferredViewResolver.resolveLoaded(documents)
        )
    }

    /**
     * Resolves the preferred active document after a successful load.
     * @param {{ id: string, documentModel: object }[]} appendedDocuments Newly parsed documents.
     * @param {string} activeView View that will be shown after the load.
     * @param {{ adoptPreferredView?: boolean, preferredDocument?: string }} options Load options.
     * @returns {string}
     */
    static resolveLoadedDocumentId(appendedDocuments, activeView, options) {
        const preferredDocumentId =
            AppControllerDocumentSelection.resolveDocumentIdByPath(
                appendedDocuments,
                String(options?.preferredDocument || '')
            )
        if (preferredDocumentId) {
            return preferredDocumentId
        }

        if (options?.adoptPreferredView) {
            return AppControllerDocumentSelection.#resolveBestLoadedDocumentId(
                appendedDocuments,
                activeView
            )
        }

        // A project can end with a document that this view does not show.
        const lastShown = appendedDocuments.findLast((entry) =>
            DocumentViewCompatibility.supportsView(
                entry?.documentModel,
                activeView
            )
        )
        return (lastShown || appendedDocuments.at(-1))?.id || ''
    }

    /**
     * Resolves the best document id for a requested view.
     * @param {{ id: string, documentModel: object }[]} documents Loaded docs.
     * @param {string} viewName Requested view.
     * @param {string} preferredDocumentId Preferred document id.
     * @param {AppControllerRecentDocuments} [recentDocuments] Order in which the documents were used.
     * @returns {string}
     */
    static resolveDocumentId(
        documents,
        viewName,
        preferredDocumentId,
        recentDocuments
    ) {
        return DocumentViewCompatibility.resolveDocumentId(
            documents,
            viewName,
            preferredDocumentId,
            recentDocuments
        )
    }

    /**
     * Resolves a session document id from a stable document file path.
     * @param {{ id: string, documentModel: object }[]} documents Loaded docs.
     * @param {string} documentPath Requested document file path.
     * @returns {string}
     */
    static resolveDocumentIdByPath(documents, documentPath) {
        const normalizedPath =
            AppControllerDocumentSelection.#normalizeDocumentPath(documentPath)
        if (!normalizedPath) {
            return ''
        }

        const matchedDocument = documents.find(
            (entry) =>
                AppControllerDocumentSelection.#normalizeDocumentPath(
                    EcadDocumentType.fileName(entry?.documentModel)
                ) === normalizedPath
        )

        return matchedDocument?.id || ''
    }

    /**
     * Builds the active-view patch while keeping the active document
     * compatible with the selected view whenever possible.
     * @param {string} viewName Requested view.
     * @param {{ activeDocumentId: string, documents: { id: string, documentModel: object }[], selectedPcbComponents?: { [documentId: string]: string } }} snapshot Current state snapshot.
     * @param {AppControllerRecentDocuments} [recentDocuments] Order in which the documents were used.
     * @returns {{ activeView: string, activeDocumentId?: string }}
     */
    static buildCompatibleViewPatch(
        viewName,
        snapshot,
        recentDocuments = new AppControllerRecentDocuments()
    ) {
        const patch = {
            activeView: viewName
        }
        const compatibleDocumentId =
            AppControllerDocumentSelection.#resolveViewDocumentId(
                viewName,
                snapshot,
                recentDocuments
            )

        if (compatibleDocumentId) {
            patch.activeDocumentId = compatibleDocumentId
        }

        return patch
    }

    /**
     * Builds the active-document patch while keeping the selected document
     * compatible with the current top-level view.
     * @param {string} documentId Requested document id.
     * @param {{ activeView: string, activeDocumentId: string, documents: { id: string, documentModel: object }[] }} snapshot Current state snapshot.
     * @returns {{ activeView?: string, activeDocumentId: string }}
     */
    static buildCompatibleDocumentPatch(documentId, snapshot) {
        const requestedDocumentId = String(documentId || '')
        const requestedDocument = (snapshot.documents || []).find(
            (entry) => entry.id === requestedDocumentId
        )
        if (
            requestedDocument &&
            DocumentViewCompatibility.supportsView(
                requestedDocument.documentModel,
                snapshot.activeView
            )
        ) {
            return { activeDocumentId: requestedDocumentId }
        }

        const requestedDocumentModel = requestedDocument?.documentModel
        const requestedView =
            AppControllerDocumentSelection.#resolveDocumentSelectionView(
                requestedDocumentModel
            )
        if (requestedView) {
            return {
                activeView: requestedView,
                activeDocumentId: requestedDocumentId
            }
        }

        return {
            activeDocumentId: AppControllerDocumentSelection.resolveDocumentId(
                snapshot.documents || [],
                snapshot.activeView,
                snapshot.activeDocumentId
            )
        }
    }

    /**
     * Resolves a preferred view for an explicitly selected renderable document.
     * @param {object | null | undefined} documentModel Parsed document model.
     * @returns {string}
     */
    static #resolveDocumentSelectionView(documentModel) {
        if (
            !documentModel ||
            documentModel.kind === 'project' ||
            documentModel.fileType === 'PrjPcb'
        ) {
            return ''
        }

        const preferredView =
            DocumentPreferredViewResolver.resolve(documentModel)
        return DocumentViewCompatibility.supportsView(
            documentModel,
            preferredView
        )
            ? preferredView
            : ''
    }

    /**
     * Resolves the document that a requested view shows.
     * @param {string} viewName Requested view.
     * @param {{ activeDocumentId?: string, documents?: { id: string, documentModel: object }[], selectedPcbComponents?: { [documentId: string]: string } }} snapshot Current state snapshot.
     * @param {AppControllerRecentDocuments} recentDocuments Order in which the documents were used.
     * @returns {string}
     */
    static #resolveViewDocumentId(viewName, snapshot, recentDocuments) {
        const documents = snapshot.documents || []
        const activeDocumentId = String(snapshot.activeDocumentId || '')
        const activeModel = documents.find(
            (entry) => entry.id === activeDocumentId
        )?.documentModel
        // Several boards or sheets can hold a part with the same designator.
        // The open one stays as long as it can show the view.
        if (DocumentViewCompatibility.supportsView(activeModel, viewName)) {
            return activeDocumentId
        }

        const compatible = documents.filter((entry) =>
            DocumentViewCompatibility.supportsView(
                entry.documentModel,
                viewName
            )
        )
        // Files opened behind the open one are what the user waits to see,
        // also when the selected part is only in an older document.
        const waiting = recentDocuments.waiting(compatible)
        const candidates = waiting.length ? waiting : compatible
        const holders = AppControllerDocumentSelection.#withSelectedComponent(
            candidates,
            activeModel,
            snapshot
        )

        return (
            AppControllerDocumentSelection.resolveDocumentId(
                recentDocuments.latest(holders.length ? holders : candidates),
                viewName,
                ''
            ) || activeDocumentId
        )
    }

    /**
     * Keeps the documents that hold the component selected in the open one.
     * @param {{ id: string, documentModel: object }[]} documents Documents to choose from.
     * @param {object | undefined} activeModel Open document model.
     * @param {{ activeDocumentId?: string, selectedPcbComponents?: { [documentId: string]: string } }} snapshot Current state snapshot.
     * @returns {{ id: string, documentModel: object }[]}
     */
    static #withSelectedComponent(documents, activeModel, snapshot) {
        const selectedKey = PcbComponentSelectionModel.resolveSelectedKey(
            snapshot.selectedPcbComponents,
            String(snapshot.activeDocumentId || '')
        )
        if (!selectedKey) {
            return []
        }

        return documents.filter((entry) =>
            PcbComponentSelectionModel.documentsShareComponent(
                activeModel,
                selectedKey,
                entry.documentModel
            )
        )
    }

    /**
     * Resolves the highest-value document for a freshly loaded compatible view.
     * @param {{ id: string, documentModel: object }[]} documents Loaded docs.
     * @param {string} viewName Requested view.
     * @returns {string}
     */
    static #resolveBestLoadedDocumentId(documents, viewName) {
        const linked = new Set()
        if (viewName === 'schematic') {
            for (const { documentModel } of documents || []) {
                const schematic =
                    KicadExtensionResolver.nativeModel(documentModel)?.schematic
                const file = EcadDocumentType.fileName(documentModel)
                for (const symbol of schematic?.sheetSymbols || []) {
                    const path = KicadSheetPath.resolve(
                        file,
                        symbol.fileName,
                        schematic.sheet?.projectFileName
                    )
                    if (path && path !== file) linked.add(path)
                }
            }
        }
        const rankedDocuments = (documents || [])
            .map((entry, index) => ({
                entry,
                index,
                child: linked.has(
                    EcadDocumentType.fileName(entry.documentModel)
                ),
                score: AppControllerDocumentSelection.#scoreLoadedDocument(
                    entry?.documentModel,
                    viewName
                )
            }))
            .filter((ranked) => Number.isFinite(ranked.score))
            .sort((left, right) => {
                // Prefer a hierarchy root even if a child sorts first in the folder.
                return (
                    Number(left.child) - Number(right.child) ||
                    right.score - left.score ||
                    left.index - right.index
                )
            })

        return rankedDocuments[0]?.entry?.id || ''
    }

    /**
     * Scores a freshly loaded document for automatic initial activation.
     * @param {object} documentModel Parsed document model.
     * @param {string} viewName Requested view.
     * @returns {number}
     */
    static #scoreLoadedDocument(documentModel, viewName) {
        if (!DocumentViewCompatibility.supportsView(documentModel, viewName)) {
            return Number.NEGATIVE_INFINITY
        }

        const sourceFormat =
            EcadFormatRegistry.sourceFormatForDocument(documentModel)
        const fileName = EcadDocumentType.fileName(documentModel).toLowerCase()
        let score =
            AppControllerDocumentSelection.#scoreSourceFormat(sourceFormat)

        if (/\.(kicad_pcb|pcbdoc|json)$/i.test(fileName)) {
            score += 20
        }

        if (fileName.includes('/')) {
            score += 5
        }

        if (/\.zip$/i.test(fileName)) {
            score -= 20
        }

        // Part libraries only preview parts; design documents come first.
        if (EcadDocumentType.isLibrary(documentModel)) {
            score -= 100
        }

        // Prefer the project root over nested copies such as backups.
        score -= EcadDocumentType.pathDepth(documentModel)

        return score
    }

    /**
     * Scores source families for automatic load selection.
     * @param {string} sourceFormat Parsed source family.
     * @returns {number}
     */
    static #scoreSourceFormat(sourceFormat) {
        const normalizedFormat = String(sourceFormat || '').toLowerCase()
        if (normalizedFormat === 'kicad' || normalizedFormat === 'altium') {
            return 400
        }

        if (normalizedFormat === 'circuitjson') {
            return 300
        }

        if (normalizedFormat === 'gerber') {
            return 100
        }

        return 200
    }

    /**
     * Normalizes document paths for URL-state matching.
     * @param {unknown} value Candidate document path.
     * @returns {string}
     */
    static #normalizeDocumentPath(value) {
        return String(value || '')
            .trim()
            .replaceAll('\\', '/')
    }
}
