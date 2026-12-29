import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'

/**
 * A symbol under the reference that a document gives it.
 * @typedef {{ reference: string, id: string }} NamedSymbol
 */

/**
 * Reads the ids of symbols. A sheet states one for each symbol on it, and a
 * board names the symbol that each of its footprints was placed for.
 *
 * Where a design shows a sheet several times, the parts of every use have
 * references of their own. The sheet names only one of them, or none at all,
 * while the ids stay the same.
 */
export class EcadSymbolIds {
    /**
     * Lists the symbols of a sheet.
     * @param {object} documentModel Document.
     * @returns {NamedSymbol[]} In the order of the `schematic_component` rows. An empty id where the file states none.
     */
    static drawn(documentModel) {
        const { altium, kicad } = EcadSymbolIds.#native(documentModel)
        return [
            ...EcadSymbolIds.#list(
                altium?.schematic?.components,
                (part) => part.uniqueId
            ),
            ...EcadSymbolIds.#list(
                // Power symbols stand for nets, so they are no components.
                kicad?.schematic?.components?.filter(
                    ({ symbolKind }) => symbolKind !== 'power'
                ),
                (part) => part.ownerIndex?.toLowerCase()
            )
        ]
    }

    /**
     * Lists the symbols that the footprints of a board were placed for. For a
     * part with several units, KiCad names one of them.
     * @param {object} documentModel Document.
     * @returns {NamedSymbol[]} In the order of the `pcb_component` rows. An empty id where the file states none.
     */
    static placed(documentModel) {
        const { altium, kicad } = EcadSymbolIds.#native(documentModel)
        return [
            ...EcadSymbolIds.#list(altium?.pcb?.components, (part) =>
                part.provenance?.sourceUniqueIdSegments?.at(-1)
            ),
            ...EcadSymbolIds.#list(kicad?.pcb?.components, (part) =>
                part.symbolPath?.split('/').at(-1)
            )
        ]
    }

    /**
     * Returns what the file of a document states.
     * @param {object} documentModel Document.
     * @returns {{ altium: object | null | undefined, kicad: object | null | undefined }}
     */
    static #native(documentModel) {
        return {
            altium: AltiumExtensionResolver.nativeModel(documentModel),
            kicad: KicadExtensionResolver.nativeModel(documentModel)
        }
    }

    /**
     * Reads the references and ids of native components.
     * @param {object[] | undefined} components Native components.
     * @param {(component: object) => string | undefined} idOf Reads the id.
     * @returns {NamedSymbol[]}
     */
    static #list(components, idOf) {
        return (components || []).map((component) => ({
            reference: String(component.designator ?? '').trim(),
            id: String(idOf(component) ?? '').trim()
        }))
    }
}
