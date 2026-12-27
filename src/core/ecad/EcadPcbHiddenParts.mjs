import { PcbComponentSelectionModel } from '../PcbComponentSelectionModel.mjs'
import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadGerberFabrication } from './EcadGerberFabrication.mjs'

/** Sides of the board by the category of the parts that lie on them. */
const PART_CATEGORIES = new Map([
    ['components-top', 'top'],
    ['components-bottom', 'bottom']
])

/**
 * Keeps parts that a drawing does not show out of clicks and selections. The
 * app hides the parts of each board side on their own.
 */
export class EcadPcbHiddenParts {
    /**
     * Lists the hidden object categories that a drawing really hides. Drawings
     * of Gerber files keep showing the parts, since their shapes do not tell
     * the side of a part.
     * @param {object} documentModel Board document.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @returns {string[]}
     */
    static hiddenCategories(documentModel, hiddenObjects) {
        const keys = Array.isArray(hiddenObjects)
            ? hiddenObjects.map(String)
            : []
        const isHiddenPart = (key) => PART_CATEGORIES.has(key)
        return keys.some(isHiddenPart) &&
            EcadGerberFabrication.nativeDocument(documentModel)
            ? keys.filter((key) => !isHiddenPart(key))
            : keys
    }

    /**
     * Leaves out candidates of hidden parts. A drawing hides a part with all
     * that belongs to it, so also with its drilled pads, which lie on neither
     * side.
     * @template {{ componentKey?: string }} T
     * @param {object} documentModel Board document.
     * @param {T[]} candidates Candidates with the keys of their parts.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @returns {T[]}
     */
    static withoutHidden(documentModel, candidates, hiddenObjects) {
        const sides = EcadPcbHiddenParts.hiddenCategories(
            documentModel,
            hiddenObjects
        ).flatMap((key) => PART_CATEGORIES.get(key) || [])
        if (!sides.length) return candidates

        const hidden = new Set()
        EcadDocumentComponents.resolve(documentModel).forEach((part, index) => {
            if (
                sides.includes(
                    PcbComponentSelectionModel.resolveComponentSide(part)
                )
            ) {
                hidden.add(
                    PcbComponentSelectionModel.resolveComponentKey(part, index)
                )
            }
        })
        return candidates.filter(
            ({ componentKey }) => !hidden.has(componentKey)
        )
    }
}
