import { PcbLayerGroups } from 'altium-toolkit/extensions'
import { PcbCandidateKind } from './PcbCandidateKind.mjs'

const SELECTABLE_KINDS = new Set([
    'component',
    'hole',
    'pad',
    'slot',
    'track',
    'via'
])

/** Kinds that are only copper on some layers of a board. */
const GERBER_COPPER_KINDS = new Set(['pad', 'track'])

/** Groups of Altium layers that hold copper. */
const COPPER_LAYER_GROUPS = new Set([
    'top-copper',
    'mid-copper',
    'bottom-copper',
    'internal-plane',
    'multi-layer'
])
const NON_COPPER_TRACE_LAYER_PATTERN =
    /(?:^|[^a-z0-9])(assembly|comment|courtyard|dimension|drawing|drill|dwg|edge|fab|keepout|legend|margin|mask|mechanical|overlay|paste|silk|silks|silkscreen|solder|user)(?:[^a-z0-9]|$)/

/**
 * Filters cross-format PCB interaction candidates by selectable semantics.
 */
export class PcbInteractionCandidatePolicy {
    /**
     * Returns selectable candidates without changing their order or identity.
     * @param {object[]} candidates Raw hit-test candidates.
     * @returns {object[]}
     */
    static filter(candidates = []) {
        return (Array.isArray(candidates) ? candidates : []).filter(
            (candidate) =>
                PcbInteractionCandidatePolicy.#isSelectable(candidate)
        )
    }

    /**
     * Returns whether one candidate represents an interactive PCB object.
     * @param {object | null | undefined} candidate Hit-test candidate.
     * @returns {boolean}
     */
    static #isSelectable(candidate) {
        const kind = PcbCandidateKind.of(candidate)
        if (!SELECTABLE_KINDS.has(kind)) return false
        if (PcbCandidateKind.isGerber(candidate)) {
            return (
                !GERBER_COPPER_KINDS.has(kind) ||
                PcbCandidateKind.token(candidate.role).includes('copper')
            )
        }
        return (
            kind !== 'track' ||
            PcbInteractionCandidatePolicy.#isCopperTrack(candidate)
        )
    }

    /**
     * Returns whether a trace-shaped candidate belongs to copper rather than
     * overlay, mechanical, mask, keepout, or other board artwork. An Altium
     * board can name its layers freely, so there the number of the layer
     * decides.
     * @param {object} candidate Trace-shaped hit-test candidate.
     * @returns {boolean}
     */
    static #isCopperTrack(candidate) {
        const source =
            candidate.source && typeof candidate.source === 'object'
                ? candidate.source
                : {}
        if (Number.isInteger(source.layerId)) {
            return COPPER_LAYER_GROUPS.has(
                PcbLayerGroups.groupForLayerId(source.layerId)
            )
        }

        const layerLabels = [
            ...(Array.isArray(candidate.layerKeys) ? candidate.layerKeys : []),
            candidate.layer,
            candidate.layerName,
            candidate.layerDisplayName,
            source.layer,
            source.layerName,
            source.layerDisplayName
        ]
            .map((value) =>
                String(value || '')
                    .trim()
                    .toLowerCase()
            )
            .filter(Boolean)

        return !layerLabels.some((layerLabel) =>
            NON_COPPER_TRACE_LAYER_PATTERN.test(layerLabel)
        )
    }
}
