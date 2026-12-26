import { PcbComponentSelectionModel } from '../core/PcbComponentSelectionModel.mjs'

/**
 * Resolves the active side used by the PCB view controller.
 */
export class PcbViewSideModel {
    /**
     * Resolves the side to show for a state of the view. A component turns the
     * board to its side once, when it gets selected. After that, the side stays
     * as the user has chosen it.
     * @param {object} documentModel PCB document model.
     * @param {unknown} requestedSide Caller-requested side.
     * @param {string} selectedComponentKey Selected component key.
     * @param {string} [shownComponentKey] Component that the view has shown as selected before.
     * @returns {'top' | 'bottom'}
     */
    static resolve(
        documentModel,
        requestedSide,
        selectedComponentKey,
        shownComponentKey = ''
    ) {
        const componentSide =
            selectedComponentKey === shownComponentKey
                ? ''
                : PcbComponentSelectionModel.resolveSelectedComponentSide(
                      documentModel,
                      selectedComponentKey
                  )

        return componentSide || PcbViewSideModel.normalize(requestedSide)
    }

    /**
     * Normalizes untrusted side input to the supported board-side names.
     * @param {unknown} side Requested side.
     * @returns {'top' | 'bottom'}
     */
    static normalize(side) {
        return side === 'bottom' ? 'bottom' : 'top'
    }
}
