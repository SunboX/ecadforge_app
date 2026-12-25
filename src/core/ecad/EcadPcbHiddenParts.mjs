import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { PcbComponentSelectionModel } from '../PcbComponentSelectionModel.mjs'
import { EcadGerberFabrication } from './EcadGerberFabrication.mjs'

const SIDES = Object.freeze(['top', 'bottom'])

/**
 * Keeps parts that a drawing does not show out of clicks and selections. The
 * app hides the parts of each board side on their own.
 */
export class EcadPcbHiddenParts {
    /**
     * Names the hidden objects for the hit tests of native boards. They look
     * for the parts of the shown side only, and call them `components`. The pads
     * of these parts are objects of their own there, like in the drawing.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @param {'top' | 'bottom'} side Shown side.
     * @returns {string[]}
     */
    static nativeObjects(hiddenObjects, side) {
        const keys = EcadPcbHiddenParts.#keys(hiddenObjects)
        return keys.includes(EcadPcbHiddenParts.#category(side))
            ? [...keys, 'components']
            : keys
    }

    /**
     * Leaves out candidates of hidden parts. Drawings of CircuitJSON hide a
     * part with all that belongs to it, so also with its drilled pads, which lie
     * on neither side. Drawings of native boards keep showing the pads.
     * @template {{ componentKey?: string }} T
     * @param {object} documentModel Board document.
     * @param {T[]} candidates Candidates with the keys of their parts.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @returns {T[]}
     */
    static withoutHidden(documentModel, candidates, hiddenObjects) {
        const keys = EcadPcbHiddenParts.#keys(hiddenObjects)
        const sides = SIDES.filter((side) =>
            keys.includes(EcadPcbHiddenParts.#category(side))
        )
        if (!sides.length || EcadPcbHiddenParts.#isNative(documentModel)) {
            return candidates
        }

        // Many candidates share a part, and each lookup goes through all parts.
        const isHidden = new Map()
        return candidates.filter(({ componentKey }) => {
            if (!isHidden.has(componentKey)) {
                const side =
                    PcbComponentSelectionModel.resolveSelectedComponentSide(
                        documentModel,
                        componentKey
                    )
                isHidden.set(componentKey, sides.includes(side))
            }
            return !isHidden.get(componentKey)
        })
    }

    /**
     * Tells whether the board is drawn from the model of its own format.
     * @param {object} documentModel Board document.
     * @returns {boolean}
     */
    static #isNative(documentModel) {
        return Boolean(
            EcadGerberFabrication.nativeDocument(documentModel) ||
            AltiumExtensionResolver.nativeModel(documentModel) ||
            KicadExtensionResolver.nativeModel(documentModel)
        )
    }

    /**
     * Returns the category of the parts on one side.
     * @param {string} side Board side.
     * @returns {string}
     */
    static #category(side) {
        return 'components-' + side
    }

    /**
     * Reads a list of object categories.
     * @param {unknown} hiddenObjects Hidden object categories.
     * @returns {string[]}
     */
    static #keys(hiddenObjects) {
        return Array.isArray(hiddenObjects) ? hiddenObjects.map(String) : []
    }
}
