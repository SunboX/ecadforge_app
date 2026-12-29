import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'

/**
 * Tells how near the open documents are to a board. Projects, their backups,
 * and other versions of a design may be open together, and all of them use the
 * same references. The nearest document belongs to the board.
 */
export class EcadDocumentDistance {
    /**
     * Rates a document by its format and its place in the folders.
     * @param {object} home Document of the board.
     * @param {object} documentModel Candidate document.
     * @returns {number[]} Whether it is another document and has another format, folders to go up and down, and whether it has another bare name. Lists that `compare` accepts.
     */
    static between(home, documentModel) {
        const format = (candidate) =>
            EcadFormatRegistry.sourceFormatForDocument(candidate)
        return [
            home === documentModel ? 0 : 1,
            format(home) === format(documentModel) ? 0 : 1,
            ...EcadProjectPath.distance(
                EcadDocumentType.fileName(home),
                EcadDocumentType.fileName(documentModel)
            )
        ]
    }

    /**
     * Compares two distances.
     * @param {number[]} left Left distance.
     * @param {number[]} right Right distance.
     * @returns {number} Negative when the left one is nearer.
     */
    static compare(left, right) {
        return EcadProjectPath.compareDistances(left, right)
    }
}
