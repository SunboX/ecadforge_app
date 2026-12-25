import { AppControllerDocumentSelection } from './AppControllerDocumentSelection.mjs'
import { DocumentViewCompatibility } from './DocumentViewCompatibility.mjs'
import { OpenedFiles } from './core/OpenedFiles.mjs'

/**
 * Elements of a document up to which its scene is prepared before a click.
 * Larger boards need so much memory that only an opened view is worth it.
 */
const ELEMENT_LIMIT = 150000

/** Prepares views that somebody is about to open. */
export class AppControllerViewIntent {
    /**
     * Prepares the 3D scene of the document that a click on the tab would show.
     * @param {string} viewName View whose tab somebody has reached.
     * @param {object} snapshot Current state snapshot.
     * @param {import('./AppControllerRecentDocuments.mjs').AppControllerRecentDocuments} recentDocuments Order in which the documents were used.
     * @param {{ prepareScene3d?: (request: { documentModel: object, sessionAssets: any[], autoSearchMissingModels: boolean }) => void }} view App view.
     * @returns {void}
     */
    static prepare(viewName, snapshot, recentDocuments, view) {
        if (viewName !== '3d' || snapshot.activeView === '3d') return
        const { activeDocumentId } =
            AppControllerDocumentSelection.buildCompatibleViewPatch(
                viewName,
                snapshot,
                recentDocuments
            )
        const documentModel = snapshot.documents?.find(
            ({ id }) => id === activeDocumentId
        )?.documentModel
        if (
            !DocumentViewCompatibility.supportsView(documentModel, viewName) ||
            documentModel.model?.length > ELEMENT_LIMIT
        ) {
            return
        }
        view.prepareScene3d?.({
            documentModel,
            sessionAssets: OpenedFiles.assetsOf(snapshot, documentModel),
            autoSearchMissingModels: snapshot.autoSearchMissingModels === true
        })
    }
}
