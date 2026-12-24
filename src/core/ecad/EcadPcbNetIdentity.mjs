import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { PcbCandidateSelectionModel } from 'circuitjson-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { NetSelectionModel } from '../NetSelectionModel.mjs'

/**
 * Connects the nets of a board with the names that its drawing states. The
 * drawing of a native model names the nets as their file does, while the list,
 * the selection, and links use the keys of the document.
 */
export class EcadPcbNetIdentity {
    /**
     * Returns how to resolve the keys of nets that the drawing of a board
     * names. Nets that the document does not list keep their name as the key.
     * @param {object} documentModel Board document.
     * @returns {(netName: string) => string}
     */
    static keysOfDrawing(documentModel) {
        const native =
            AltiumExtensionResolver.nativeModel(documentModel) ||
            KicadExtensionResolver.nativeModel(documentModel)
        if (!native?.pcb) return (netName) => netName

        const nets = NetSelectionModel.resolveDeclaredNets(documentModel)
        return (netName) => nets.keyOfRawName(netName.trim()) || netName
    }

    /**
     * Names the nets of hit-test candidates as the file does, and writes the
     * key of the net beside the name where both differ.
     * @param {object} documentModel Board document.
     * @param {object[]} candidates Hit-test candidates from the drawing.
     * @returns {object[]}
     */
    static withNetKeys(documentModel, candidates) {
        return EcadPcbNetIdentity.#withNets(
            documentModel,
            candidates,
            EcadPcbNetIdentity.keysOfDrawing(documentModel)
        )
    }

    /**
     * Does the same for candidates from the rows of a document. These name
     * their nets by the keys.
     * @param {object} documentModel Board document.
     * @param {object[]} candidates Candidates from the rows.
     * @returns {object[]}
     */
    static withRawNetNames(documentModel, candidates) {
        return EcadPcbNetIdentity.#withNets(
            documentModel,
            candidates,
            (netName) => netName
        )
    }

    /**
     * Returns the net key of one candidate.
     * @param {object | null | undefined} candidate Hit-test candidate.
     * @returns {string} Net key, or an empty text for candidates without a net.
     */
    static candidateKey(candidate) {
        return (
            candidate?.netKey || PcbCandidateSelectionModel.netName(candidate)
        )
    }

    /**
     * Writes name and key of the net to every candidate that states one.
     * @param {object} documentModel Board document.
     * @param {object[]} candidates Candidates.
     * @param {(netName: string) => string} keyOf Resolves the key from the stated name.
     * @returns {object[]}
     */
    static #withNets(documentModel, candidates, keyOf) {
        if (!Array.isArray(candidates) || !candidates.length) return candidates

        const nets = NetSelectionModel.resolveDeclaredNets(documentModel)
        return candidates.map((candidate) => {
            const netName = PcbCandidateSelectionModel.netName(candidate)
            const netKey = netName && keyOf(netName)
            const rawName = nets.rawName(netKey)
            return rawName === netKey
                ? candidate
                : { ...candidate, netName: rawName, netKey }
        })
    }
}
