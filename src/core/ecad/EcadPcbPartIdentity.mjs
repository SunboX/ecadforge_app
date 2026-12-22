import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { PcbComponentSelectionModel } from '../PcbComponentSelectionModel.mjs'
import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'

/**
 * Connects the component rows of a board with the parts of the native model
 * it is drawn from. Both list the same parts in the same order, while a
 * reference alone may stand for several of them.
 */
export class EcadPcbPartIdentity {
    /** @type {WeakMap<object[], object>} */
    static #boards = new WeakMap()

    /**
     * Writes the key of the part that was hit to every hit-test candidate,
     * and the reference beside it where the key is not the reference.
     * @param {object} documentModel Board document.
     * @param {object[]} candidates Hit-test candidates.
     * @returns {object[]}
     */
    static withComponentKeys(documentModel, candidates) {
        if (!Array.isArray(candidates) || !candidates.length) return candidates

        const board = EcadPcbPartIdentity.#board(documentModel)
        return candidates.map((candidate) => {
            const named = String(candidate?.componentKey ?? '').trim()
            // Texts name their footprint, but no component: a reference may
            // lie on a neighbor, and a click there means the neighbor.
            if (!named && String(candidate?.componentId ?? '').trim()) {
                return candidate
            }

            const index = EcadPcbPartIdentity.#ownerIndex(candidate, board)
            const part =
                (index < 0 ? null : board.parts[index]) ||
                board.partsByKey.get(named)
            const componentKey = part?.key || named
            if (!componentKey) return candidate

            return {
                ...candidate,
                componentKey,
                componentId: candidate.componentId || componentKey,
                ...(part && part.reference !== componentKey
                    ? { componentReference: part.reference }
                    : {})
            }
        })
    }

    /**
     * Resolves how a drawing marks the elements of one part. Drawings of
     * native models state references and ids of these models, so only the ids
     * tell parts with a shared reference apart. Other drawings state the key.
     * @param {object} documentModel Board document.
     * @param {string} componentKey Selected component key.
     * @returns {{ key: string, isShared: boolean, footprintId: string, componentIndex: number | null }}
     */
    static renderedPart(documentModel, componentKey) {
        const record = PcbComponentSelectionModel.componentRecord(
            documentModel,
            componentKey
        )
        const native = record
            ? EcadPcbPartIdentity.#board(documentModel).native[record.index]
            : null
        return {
            key: String(componentKey || '').trim(),
            isShared:
                Boolean(record) &&
                PcbComponentSelectionModel.isSharedReference(
                    documentModel,
                    record.reference
                ),
            footprintId: String(native?.footprintId || ''),
            componentIndex: EcadPcbPartIdentity.#integer(native?.componentIndex)
        }
    }

    /**
     * Resolves the key of the part with an index of the native model.
     * @param {object} documentModel Board document.
     * @param {unknown} componentIndex Index as native elements state it.
     * @returns {string} Component key, or an empty text.
     */
    static keyOfComponentIndex(documentModel, componentIndex) {
        const board = EcadPcbPartIdentity.#board(documentModel)
        const position = EcadPcbPartIdentity.#ownerIndex(
            { source: { componentIndex } },
            board
        )
        return board.parts[position]?.key || ''
    }

    /**
     * Lists the parts of a board with their keys, and the positions of the
     * native parts by the ids that native elements name.
     * @param {object} documentModel Board document.
     * @returns {{ native: object[], positions: Map<string, number>, parts: { key: string, reference: string }[], partsByKey: Map<string, { key: string, reference: string }> }}
     */
    static #board(documentModel) {
        const rows = EcadDocumentComponents.resolve(documentModel)
        const cached = EcadPcbPartIdentity.#boards.get(rows)
        if (cached) return cached

        const model =
            AltiumExtensionResolver.nativeModel(documentModel) ||
            KicadExtensionResolver.nativeModel(documentModel) ||
            documentModel
        const native = Array.isArray(model?.pcb?.components)
            ? model.pcb.components
            : []
        const positions = new Map()
        native.forEach((component, position) => {
            const owner = EcadPcbPartIdentity.#integer(
                component?.componentIndex
            )
            for (const name of [
                component?.footprintId
                    ? 'footprint=' + component.footprintId
                    : '',
                owner === null ? '' : 'index=' + owner
            ]) {
                if (name && !positions.has(name)) positions.set(name, position)
            }
        })
        const parts = EcadPcbPartIdentity.#names(rows)
        const board = {
            native: native.length === rows.length ? native : [],
            positions,
            // Rows of another number cannot be told apart by their position.
            parts:
                native.length && native.length !== rows.length
                    ? EcadPcbPartIdentity.#names(native)
                    : parts,
            partsByKey: new Map(parts.map((part) => [part.key, part]))
        }
        EcadPcbPartIdentity.#boards.set(rows, board)
        return board
    }

    /**
     * Lists keys and references of components.
     * @param {object[]} components Component rows or native parts.
     * @returns {{ key: string, reference: string }[]}
     */
    static #names(components) {
        return components.map((component, index) => ({
            key: PcbComponentSelectionModel.resolveComponentKey(
                component,
                index
            ),
            reference: PcbComponentSelectionModel.resolveComponentReference(
                component,
                index
            )
        }))
    }

    /**
     * Finds the position of the part that owns one hit-test candidate.
     * @param {object} candidate Hit-test candidate.
     * @param {{ positions: Map<string, number>, parts: object[] }} board Parts of the board.
     * @returns {number} Position of the part, or -1.
     */
    static #ownerIndex(candidate, board) {
        const source = candidate?.source
        for (const id of [
            candidate?.componentId,
            source?.footprintId,
            source?.ownerId,
            source?.id
        ]) {
            const position = board.positions.get('footprint=' + id)
            if (id && position !== undefined) return position
        }

        const owner = EcadPcbPartIdentity.#integer(
            source?.componentIndex ?? source?.ownerIndex
        )
        if (owner === null) return -1
        return (
            board.positions.get('index=' + owner) ??
            (board.parts[owner] ? owner : -1)
        )
    }

    /**
     * Returns an integer field, or null when it holds none.
     * @param {unknown} value Field value.
     * @returns {number | null}
     */
    static #integer(value) {
        if (value === undefined || value === null || value === '') return null
        const number = Number(value)
        return Number.isInteger(number) ? number : null
    }
}
