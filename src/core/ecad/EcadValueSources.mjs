import { EcadDesignMatch } from './EcadDesignMatch.mjs'
import { EcadDocumentDistance } from './EcadDocumentDistance.mjs'
import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadPartFacts } from './EcadPartFacts.mjs'
import { EcadSheetUses } from './EcadSheetUses.mjs'

/** @typedef {{ documentModel: object, match: EcadDesignMatch, distance: number[] }} Source */

/**
 * Finds the documents that state the values of the parts of a board: its
 * sheets and parts lists, and the board itself. Another board states the values
 * of its own parts, and a library those of none.
 */
export class EcadValueSources {
    /** @type {Source[]} The first one goes first. */
    #sources

    /**
     * @param {object} board Board document.
     * @param {{ documentModel: object, opening?: number }[]} documents Open documents.
     */
    constructor(board, documents) {
        const documentModels = documents.map((entry) => entry.documentModel)
        const dropped = EcadSheetUses.droppedModels(documents)
        const source = (documentModel) => ({
            documentModel,
            match: new EcadDesignMatch(
                board,
                documentModel,
                documentModels,
                dropped.has(documentModel)
            ),
            distance: EcadDocumentDistance.between(board, documentModel)
        })
        const others = documentModels
            .filter(
                (documentModel) =>
                    documentModel &&
                    documentModel !== board &&
                    !EcadDocumentType.isPcb(documentModel) &&
                    !EcadDocumentType.isLibrary(documentModel)
            )
            .map(source)
            .sort((left, right) =>
                EcadDocumentDistance.compare(left.distance, right.distance)
            )
        const isDropped = ({ documentModel }) => dropped.has(documentModel)
        this.#sources = [
            ...others.filter((other) => !isDropped(other)),
            source(board),
            // Values of sheets that the design shows no more may be old.
            ...others.filter(isDropped)
        ]
    }

    /**
     * Lists the documents that may state the value of a part. Those that show
     * another part under its reference are left out. So are sheets that lie
     * farther away than one that draws the part, as they belong to another
     * design, such as a second version in the same folder.
     * @param {string} reference Reference of the part.
     * @returns {Generator<object>} Document models, the first one goes first.
     */
    *of(reference) {
        let nearest = null
        for (const { documentModel, match, distance } of this.#sources) {
            if (match.isOtherPart(reference)) continue

            if (
                EcadDocumentType.isSchematic(documentModel) &&
                EcadPartFacts.of(documentModel).has(reference)
            ) {
                nearest ||= distance
                if (EcadDocumentDistance.compare(distance, nearest) > 0) {
                    continue
                }
            }
            yield documentModel
        }
    }
}
