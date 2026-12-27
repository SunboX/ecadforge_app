import { PcbCandidateKind } from './PcbCandidateKind.mjs'
import { UiText } from './UiText.mjs'

/** Message keys of the names of the board objects. */
const KIND_LABELS = new Map([
    ['board', 'sidebar.interactionBoard'],
    ['component', 'sidebar.interactionComponent'],
    ['courtyard', 'sidebar.interactionCourtyard'],
    ['cutout', 'sidebar.interactionCutout'],
    ['dimension', 'sidebar.interactionDimension'],
    ['fabrication', 'sidebar.objectFabrication'],
    ['hole', 'sidebar.interactionHole'],
    ['keepout', 'sidebar.interactionKeepout'],
    ['note', 'sidebar.interactionNote'],
    ['pad', 'sidebar.interactionPad'],
    ['silkscreen', 'sidebar.objectSilkscreen'],
    ['slot', 'sidebar.interactionSlot'],
    ['solder-mask', 'sidebar.objectSolderMask'],
    ['solder-paste', 'sidebar.objectSolderPaste'],
    ['text', 'sidebar.interactionText'],
    ['track', 'sidebar.interactionTrack'],
    ['via', 'sidebar.interactionVia'],
    ['zone', 'sidebar.interactionZone']
])

/**
 * Renders transient PCB hover and bounds interaction candidates in the sidebar.
 */
export class ViewerSidebarInteractionInspectorRenderer {
    /**
     * Renders the current PCB interaction inspector.
     * @param {{ activeDocumentId?: string, pcbInteractionPreview?: object }} snapshot Viewer snapshot.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static render(snapshot, translate) {
        const t = UiText.createTranslator(translate)
        const preview = snapshot?.pcbInteractionPreview
        const candidates = Array.isArray(preview?.candidates)
            ? preview.candidates
            : []
        if (
            !preview ||
            !candidates.length ||
            String(preview.documentId || '') !==
                String(snapshot?.activeDocumentId || '')
        ) {
            return ''
        }
        // The views get copies of the clicked objects. The chosen one is always
        // the first with its kind, part, and net.
        const selectedIndex = candidates.findIndex((candidate) =>
            ViewerSidebarInteractionInspectorRenderer.#isAlike(
                candidate,
                preview.selectedCandidate
            )
        )

        return (
            '<section class="viewer-sidebar__interaction" data-pcb-interaction-inspector="true" data-pcb-interaction-source="' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                preview.source || ''
            ) +
            '"><h4>' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                t('sidebar.pcbInteraction')
            ) +
            '</h4><div class="viewer-sidebar__interaction-point">' +
            ViewerSidebarInteractionInspectorRenderer.#formatPoint(
                preview.point
            ) +
            '</div><div class="viewer-sidebar__interaction-list">' +
            candidates
                .map((candidate, index) =>
                    ViewerSidebarInteractionInspectorRenderer.#renderCandidate(
                        candidate,
                        index,
                        index === selectedIndex,
                        t
                    )
                )
                .join('') +
            '</div></section>'
        )
    }

    /**
     * Renders one interaction candidate row.
     * @param {object} candidate Candidate row.
     * @param {number} index Candidate index.
     * @param {boolean} isSelected Whether the row shows the chosen object.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderCandidate(candidate, index, isSelected, translate) {
        const detail = [
            candidate?.componentReference || candidate?.componentKey,
            ViewerSidebarInteractionInspectorRenderer.#netName(candidate),
            candidate?.layer || candidate?.layerKey
        ]
            .map((value) => String(value || '').trim())
            .filter(Boolean)
            .join(' · ')

        return (
            '<span class="viewer-sidebar__interaction-row' +
            (isSelected ? ' is-selected' : '') +
            '" data-pcb-interaction-candidate="' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(index) +
            '"><strong>' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                ViewerSidebarInteractionInspectorRenderer.#kindLabel(
                    candidate,
                    translate
                )
            ) +
            '</strong><span>' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                detail || '-'
            ) +
            '</span>' +
            ViewerSidebarInteractionInspectorRenderer.#renderGroups(
                candidate,
                translate
            ) +
            '</span>'
        )
    }

    /**
     * Tells whether two objects have the same kind, part, and net.
     * @param {object} candidate Candidate row.
     * @param {object | null | undefined} other Other object, if there is one.
     * @returns {boolean}
     */
    static #isAlike(candidate, other) {
        const [facts, otherFacts] = [candidate, other].map((object) =>
            JSON.stringify([
                PcbCandidateKind.of(object),
                String(object?.componentKey || ''),
                ViewerSidebarInteractionInspectorRenderer.#netName(object)
            ])
        )
        return Boolean(other) && facts === otherFacts
    }

    /**
     * Returns the name of what an object is. Rare kinds without a translation
     * keep the word of their format.
     * @param {object} candidate Candidate row.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #kindLabel(candidate, translate) {
        const kind = PcbCandidateKind.of(candidate)
        const labelKey = KIND_LABELS.get(kind)
        return labelKey ? translate(labelKey) : kind.replaceAll('-', ' ')
    }

    /**
     * Renders group summary rows for one candidate.
     * @param {object} candidate Candidate row.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderGroups(candidate, translate) {
        const groups = Array.isArray(candidate?.groups) ? candidate.groups : []
        if (!groups.length) return ''
        return (
            '<span class="viewer-sidebar__interaction-groups">' +
            groups
                .map((group) =>
                    ViewerSidebarInteractionInspectorRenderer.#renderGroup(
                        group,
                        translate
                    )
                )
                .join('') +
            '</span>'
        )
    }

    /**
     * Renders one group summary.
     * @param {object} group Group summary.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderGroup(group, translate) {
        const detail = [
            ViewerSidebarInteractionInspectorRenderer.#countLabel(
                group.componentCount,
                translate,
                'sidebar.interactionComponentsOne',
                'sidebar.interactionComponentsOther'
            ),
            ViewerSidebarInteractionInspectorRenderer.#countLabel(
                group.memberCount,
                translate,
                'sidebar.interactionMembersOne',
                'sidebar.interactionMembersOther'
            ),
            group.anchorAlignment,
            group.positionMode,
            group.childLayoutMode,
            group.layoutMode,
            ViewerSidebarInteractionInspectorRenderer.#traceClearance(group)
        ]
            .map((value) => String(value || '').trim())
            .filter(Boolean)
            .join(' | ')

        return (
            '<span class="viewer-sidebar__interaction-group" data-pcb-interaction-group-id="' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                group.id || ''
            ) +
            '"><strong>' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(
                group.name || group.id || translate('sidebar.interactionGroup')
            ) +
            '</strong><span>' +
            ViewerSidebarInteractionInspectorRenderer.#escapeHtml(detail) +
            '</span></span>'
        )
    }

    /**
     * Formats a counted label, or nothing when there is nothing to count.
     * @param {unknown} value Count value.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {string} oneKey Message key for exactly one.
     * @param {string} otherKey Message key for every other amount.
     * @returns {string}
     */
    static #countLabel(value, translate, oneKey, otherKey) {
        const count = Number(value)
        if (!Number.isFinite(count) || count <= 0) return ''
        return UiText.formatCount(translate, count, oneKey, otherKey)
    }

    /**
     * Formats autorouter trace clearance.
     * @param {object} group Group summary.
     * @returns {string}
     */
    static #traceClearance(group) {
        const value = Number(group?.autorouterTraceClearance)
        if (!Number.isFinite(value)) return ''
        return (
            ViewerSidebarInteractionInspectorRenderer.#compactNumber(value) +
            ' mm'
        )
    }

    /**
     * Formats a compact number.
     * @param {number} value Numeric value.
     * @returns {string}
     */
    static #compactNumber(value) {
        return value.toFixed(3).replace(/0+$/u, '').replace(/\.$/u, '')
    }

    /**
     * Formats an interaction point with stable decimal precision.
     * @param {object | null | undefined} point Point candidate.
     * @returns {string}
     */
    static #formatPoint(point) {
        return [
            ViewerSidebarInteractionInspectorRenderer.#number(point?.x),
            ViewerSidebarInteractionInspectorRenderer.#number(point?.y)
        ].join(', ')
    }

    /**
     * Returns one candidate net name.
     * @param {object | null | undefined} candidate Candidate row.
     * @returns {string}
     */
    static #netName(candidate) {
        return String(
            candidate?.netName ?? candidate?.net ?? candidate?.net_name ?? ''
        ).trim()
    }

    /**
     * Formats one numeric value.
     * @param {unknown} value Numeric value.
     * @returns {string}
     */
    static #number(value) {
        const number = Number(value)
        return Number.isFinite(number) ? number.toFixed(2) : '0.00'
    }

    /**
     * Escapes markup text.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
