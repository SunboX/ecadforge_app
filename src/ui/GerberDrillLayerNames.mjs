import { EcadGerberFabrication } from '../core/ecad/EcadGerberFabrication.mjs'

const PLATING_BY_ROLE = {
    'plated-drill': true,
    'nonplated-drill': false
}

/**
 * Names the drill files of a Gerber package. Most packages have several of
 * them, so their names state the plating, or the file if that is equal too.
 */
export class GerberDrillLayerNames {
    /**
     * Checks whether a layer comes from a drill file.
     * @param {any} layer Layer metadata.
     * @returns {boolean}
     */
    static isDrillLayer(layer) {
        return Object.hasOwn(
            PLATING_BY_ROLE,
            GerberDrillLayerNames.#role(layer)
        )
    }

    /**
     * Returns the shortest name that no other drill file of the package has.
     * @param {any} layer Layer metadata of a drill file.
     * @param {any} documentModel Active document model.
     * @returns {string}
     */
    static resolve(layer, documentModel) {
        const files = EcadGerberFabrication.layers(documentModel).filter(
            GerberDrillLayerNames.isDrillLayer
        )
        const own = files.find((file) => file.id === layer?.id) || layer
        const others = files.filter((file) => file !== own)

        const names = [
            GerberDrillLayerNames.#kind,
            GerberDrillLayerNames.#kindAndPlating,
            GerberDrillLayerNames.#fileName
        ]
        const unique = names.find((nameOf) =>
            others.every((other) => nameOf(other) !== nameOf(own))
        )
        return (unique || GerberDrillLayerNames.#fileName)(own)
    }

    /**
     * Returns the kind of the holes.
     * @param {any} layer Layer metadata.
     * @returns {string}
     */
    static #kind(layer) {
        const text = [layer?.name, layer?.fileName, layer?.id]
            .filter((value) => value !== undefined && value !== null)
            .join(' ')
        return /\bslot[-_\s]?holes?\b|\bslots?\b/iu.test(text) ? 'Slot' : 'Drl'
    }

    /**
     * Returns the kind of the holes and whether they are plated. Files with
     * both kinds of holes state no plating.
     * @param {any} layer Layer metadata.
     * @returns {string}
     */
    static #kindAndPlating(layer) {
        const kind = GerberDrillLayerNames.#kind(layer)
        const holes = Array.isArray(layer?.drills) ? layer.drills : []
        const isPlated = holes.length
            ? holes[0].plated !== false
            : PLATING_BY_ROLE[GerberDrillLayerNames.#role(layer)]
        if (holes.some((hole) => (hole.plated !== false) !== isPlated)) {
            return kind
        }
        return `${kind} ${isPlated ? 'PTH' : 'NPTH'}`
    }

    /**
     * Returns the name of the file without its folders.
     * @param {any} layer Layer metadata.
     * @returns {string}
     */
    static #fileName(layer) {
        const path = String(layer?.fileName || layer?.name || layer?.id || '')
        return path.split(/[\\/]/u).filter(Boolean).pop() || path
    }

    /**
     * Returns the role of a layer.
     * @param {any} layer Layer metadata.
     * @returns {string}
     */
    static #role(layer) {
        return String(layer?.role || '')
            .trim()
            .toLowerCase()
    }
}
