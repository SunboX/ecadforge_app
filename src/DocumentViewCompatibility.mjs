import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { EcadDocumentDiagnostics } from './core/ecad/EcadDocumentDiagnostics.mjs'
import { EcadDocumentType } from './core/ecad/EcadDocumentType.mjs'

/**
 * Resolves which loaded document can render a requested top-level view.
 */
export class DocumentViewCompatibility {
    /**
     * Returns true when a session document can render the requested view.
     * @param {object | null | undefined} documentModel Document model.
     * @param {string} viewName Requested view id.
     * @returns {boolean}
     */
    static supportsView(documentModel, viewName) {
        if (!documentModel || typeof documentModel !== 'object') {
            return false
        }

        if (viewName === 'schematic') {
            return (
                Boolean(documentModel.schematic) ||
                // A blank linked page has no symbols but can still be opened.
                documentModel.extensions?.kicad?.kind === 'schematic' ||
                DocumentViewCompatibility.#hasElementPrefix(
                    documentModel,
                    'schematic_'
                )
            )
        }

        if (viewName === 'pcb') {
            return (
                Boolean(documentModel.pcb) ||
                DocumentViewCompatibility.#hasElementPrefix(
                    documentModel,
                    'pcb_'
                )
            )
        }

        if (viewName === '3d') {
            return (
                Boolean(documentModel.pcb) ||
                DocumentViewCompatibility.#hasElementPrefix(
                    documentModel,
                    'pcb_'
                )
            )
        }

        if (viewName === 'bom') {
            return (
                Array.isArray(documentModel.bom) ||
                DocumentViewCompatibility.#hasElementType(
                    documentModel,
                    'source_component'
                )
            )
        }

        if (viewName === 'diagnostics') {
            return (
                Array.isArray(documentModel.diagnostics) ||
                EcadDocumentDiagnostics.resolve(documentModel).length > 0
            )
        }

        return false
    }

    /**
     * Resolves the session document id that best matches the requested view.
     * @param {{ id: string, documentModel: object }[]} documents Loaded docs.
     * @param {string} viewName Requested view id.
     * @param {string} preferredDocumentId Preferred current document id.
     * @param {import('./AppControllerRecentDocuments.mjs').AppControllerRecentDocuments} [recentDocuments] Order in which the documents were used. The one used last stands in for a preferred one that does not fit.
     * @returns {string}
     */
    static resolveDocumentId(
        documents,
        viewName,
        preferredDocumentId,
        recentDocuments
    ) {
        const preferredDocument = documents.find(
            (entry) => entry.id === preferredDocumentId
        )
        if (
            preferredDocument &&
            DocumentViewCompatibility.supportsView(
                preferredDocument.documentModel,
                viewName
            )
        ) {
            return preferredDocument.id
        }

        const compatible = documents.filter((entry) =>
            DocumentViewCompatibility.supportsView(
                entry.documentModel,
                viewName
            )
        )
        const compatibleDocument = DocumentViewCompatibility.#bestDocument(
            recentDocuments?.latest(compatible) || compatible
        )
        if (compatibleDocument) {
            return compatibleDocument.id
        }

        return preferredDocumentId || documents[0]?.id || ''
    }

    /**
     * Picks the document a user most likely means: design documents before
     * part libraries, then the shallowest source path (project root before
     * nested copies), then load order.
     * @param {{ id: string, documentModel: object }[]} documents Documents to choose from.
     * @returns {{ id: string, documentModel: object } | null}
     */
    static #bestDocument(documents) {
        let best = null
        let bestRank = null
        for (const entry of documents) {
            const rank = [
                EcadDocumentType.isLibrary(entry.documentModel) ? 1 : 0,
                EcadDocumentType.pathDepth(entry.documentModel)
            ]
            // Strictly better only, so ties keep the earlier load order.
            if (
                !bestRank ||
                rank[0] < bestRank[0] ||
                (rank[0] === bestRank[0] && rank[1] < bestRank[1])
            ) {
                best = entry
                bestRank = rank
            }
        }
        return best
    }

    /**
     * Returns true when a standards-shaped element array has a type prefix.
     * @param {object | object[]} documentModel Document model.
     * @param {string} prefix Element type prefix.
     * @returns {boolean}
     */
    static #hasElementPrefix(documentModel, prefix) {
        if (!EcadFormatRegistry.isCircuitJsonDocument(documentModel)) {
            return false
        }

        const elements =
            EcadFormatRegistry.circuitJsonElementsForDocument(documentModel)
        return elements.some((element) =>
            String(element?.type || '').startsWith(prefix)
        )
    }

    /**
     * Returns true when a standards-shaped document has one exact type.
     * @param {object | object[]} documentModel Document model.
     * @param {string} type Exact CircuitJSON element type.
     * @returns {boolean}
     */
    static #hasElementType(documentModel, type) {
        if (!EcadFormatRegistry.isCircuitJsonDocument(documentModel)) {
            return false
        }
        return EcadFormatRegistry.circuitJsonElementsForDocument(
            documentModel
        ).some((element) => String(element?.type || '') === type)
    }
}
