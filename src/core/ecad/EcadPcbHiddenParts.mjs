import { PcbComponentSelectionModel } from '../PcbComponentSelectionModel.mjs'
import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadGerberFabrication } from './EcadGerberFabrication.mjs'

const SIDES = Object.freeze(['top', 'bottom'])

/**
 * Keeps parts that a drawing does not show out of clicks and selections. The
 * app hides the parts of each board side on their own.
 */
export class EcadPcbHiddenParts {
    /**
     * Leaves out candidates of hidden parts. A drawing hides a part with all
     * that belongs to it, so also with its drilled pads, which lie on neither
     * side. Only drawings of Gerber files keep showing it, since their shapes
     * do not tell the side of a part.
     * @template {{ componentKey?: string }} T
     * @param {object} documentModel Board document.
     * @param {T[]} candidates Candidates with the keys of their parts.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @returns {T[]}
     */
    static withoutHidden(documentModel, candidates, hiddenObjects) {
        const keys = Array.isArray(hiddenObjects)
            ? hiddenObjects.map(String)
            : []
        const sides = SIDES.filter((side) =>
            keys.includes('components-' + side)
        )
        if (
            !sides.length ||
            EcadGerberFabrication.nativeDocument(documentModel)
        ) {
            return candidates
        }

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
