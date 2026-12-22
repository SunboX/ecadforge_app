import { PcbComponentSelectionModel } from '../PcbComponentSelectionModel.mjs'
import { EcadPcbPartIdentity } from './EcadPcbPartIdentity.mjs'

/**
 * Tells the parts of a native 3D scene apart. Native scene builders name
 * their entries by the reference, which several parts of a board may share.
 */
export class EcadScene3dComponentKeys {
    /**
     * Adds component keys to the scene entries whose reference names several
     * parts. Scenes of all other boards stay as they are.
     * @param {object} scene Native scene description.
     * @param {object} documentModel Board document.
     * @returns {object} Scene with component keys.
     */
    static apply(scene, documentModel) {
        const parts = EcadScene3dComponentKeys.#sharedParts(
            scene,
            documentModel
        )
        if (!parts.length) return scene

        const keyByComponent = new Map(
            parts.map((part) => [part.component, part.key])
        )
        const withKeys = (entries, keyOf) =>
            entries.map((entry) => {
                const componentKey = keyOf(entry)
                return componentKey ? { ...entry, componentKey } : entry
            })
        const result = {
            ...scene,
            components: withKeys(scene.components, (component) =>
                keyByComponent.get(component)
            )
        }
        for (const field of ['externalPlacements', 'staticBodyPlacements']) {
            if (!Array.isArray(scene[field])) continue
            result[field] = withKeys(scene[field], (placement) =>
                EcadScene3dComponentKeys.#nearestKey(placement, parts)
            )
        }
        return result
    }

    /**
     * Lists the scene components whose key is not their reference.
     * @param {object} scene Native scene description.
     * @param {object} documentModel Board document.
     * @returns {{ component: object, key: string }[]}
     */
    static #sharedParts(scene, documentModel) {
        const components = Array.isArray(scene?.components)
            ? scene.components
            : []
        return components
            .map((component) => ({
                component,
                key: EcadPcbPartIdentity.keyOfComponentIndex(
                    documentModel,
                    component?.componentIndex
                )
            }))
            .filter(
                ({ key }) =>
                    key &&
                    PcbComponentSelectionModel.isSharedReference(
                        documentModel,
                        PcbComponentSelectionModel.resolveReference(
                            documentModel,
                            key
                        )
                    )
            )
    }

    /**
     * Resolves the part that a model belongs to. Models state the reference
     * only, so the nearest part of the same side with it is the owner.
     * @param {object} placement Model placement.
     * @param {{ component: object, key: string }[]} parts Parts with shared references.
     * @returns {string} Component key, or an empty text.
     */
    static #nearestKey(placement, parts) {
        const ranked = parts
            .filter(
                ({ component }) => component.designator === placement.designator
            )
            .map(({ component, key }) => ({
                key,
                isOtherSide: component.mountSide !== placement.mountSide,
                distance: Math.hypot(
                    Number(component.positionMil?.x || 0) -
                        Number(placement.positionMil?.x || 0),
                    Number(component.positionMil?.y || 0) -
                        Number(placement.positionMil?.y || 0)
                )
            }))
            .sort(
                (left, right) =>
                    left.isOtherSide - right.isOtherSide ||
                    left.distance - right.distance
            )
        return ranked[0]?.key || ''
    }
}
