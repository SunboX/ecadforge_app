import { PcbInteractionPrimitiveModel } from 'circuitjson-toolkit/extensions'
import { EcadCircuitJsonContext } from './EcadCircuitJsonContext.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'

/**
 * Resolves the pads, tracks, vias, nets, and anchors that the board views work
 * with. The toolkit prepares a bare document again on every request, which takes
 * half a second for a large board. So all consumers share one preparation.
 */
export class EcadPcbPrimitives {
    /**
     * Returns the primitives of a document, prepared once.
     * @param {unknown} documentModel Document model.
     * @returns {ReturnType<typeof PcbInteractionPrimitiveModel.build>}
     */
    static resolve(documentModel) {
        return PcbInteractionPrimitiveModel.build(
            EcadPcbPrimitives.#preparedDocument(documentModel)
        )
    }

    /**
     * Returns the nets of a document. They need none of the reports, such as
     * trace lengths, so that the first click on a net does not wait for them.
     * @param {unknown} documentModel Document model.
     * @returns {ReturnType<typeof PcbInteractionPrimitiveModel.build>['nets']}
     */
    static resolveNets(documentModel) {
        return PcbInteractionPrimitiveModel.buildGeometry(
            EcadPcbPrimitives.#preparedDocument(documentModel)
        ).nets
    }

    /**
     * Returns the shared context of a CircuitJSON document.
     * @param {unknown} documentModel Document model.
     * @returns {unknown} Context, or the document itself in other formats.
     */
    static #preparedDocument(documentModel) {
        return EcadFormatRegistry.isCircuitJsonDocument(documentModel)
            ? EcadCircuitJsonContext.prepare(documentModel)
            : documentModel
    }
}
