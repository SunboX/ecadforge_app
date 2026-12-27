import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { KicadSheetPath } from '../KicadSheetPath.mjs'
import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'

/** Finds the opened drawing named by a KiCad hierarchical sheet symbol. */
export class KicadSheetNavigation {
    /**
     * Resolve against the current drawing, never a basename or another opening
     * of the same project. An ambiguous spelling must not open the wrong sheet.
     * @param {object} snapshot Current viewer state.
     * @param {string} sheetFile File field of the clicked sheet.
     * @returns {string} Session document id, or empty when unavailable.
     */
    static documentId(snapshot, sheetFile) {
        const documents = snapshot?.documents || []
        const parent = documents.find(
            ({ id }) => id === snapshot.activeDocumentId
        )
        if (!parent || snapshot.activeView !== 'schematic') return ''
        const native = KicadExtensionResolver.nativeModel(parent.documentModel)
        const path = KicadSheetPath.resolve(
            EcadDocumentType.fileName(parent.documentModel),
            sheetFile,
            native?.schematic?.sheet?.projectFileName
        )
        if (!path) return ''

        const folded = path.toLowerCase()
        const exact = []
        const alternatives = []
        for (const entry of documents) {
            if (entry.opening !== parent.opening) continue
            const name = EcadDocumentType.fileName(
                entry.documentModel
            ).replaceAll('\\', '/')
            if (name === path) exact.push(entry)
            else if (name.toLowerCase() === folded) alternatives.push(entry)
        }
        const matches = exact.length ? exact : alternatives
        return matches.length === 1 && matches[0] !== parent
            ? matches[0].id
            : ''
    }
}
