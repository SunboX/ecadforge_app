import { EcadDocumentComponents } from './ecad/EcadDocumentComponents.mjs'

/**
 * Resolves PCB component selection state shared by sidebar and rendering.
 */
export class PcbComponentSelectionModel {
    /**
     * Returns a stable component key for state and DOM events. It is the
     * reference of the part, unless several parts of a board share it.
     * @param {any} component Component metadata.
     * @param {number} index Component index.
     * @returns {string}
     */
    static resolveComponentKey(component, index = 0) {
        return (
            String(component?.componentKey ?? '').trim() ||
            PcbComponentSelectionModel.resolveComponentReference(
                component,
                index
            )
        )
    }

    /**
     * Returns the reference that names a component in views, schematics, and
     * parts lists. Several parts of a board may share it.
     * @param {any} component Component metadata.
     * @param {number} index Component index.
     * @returns {string}
     */
    static resolveComponentReference(component, index = 0) {
        return String(
            component?.designator ??
                component?.reference ??
                component?.refdes ??
                component?.name ??
                'Component ' + (index + 1)
        ).trim()
    }

    /**
     * Resolves the selected component key for one document.
     * @param {{ [documentId: string]: string }} selectedPcbComponents Selection map.
     * @param {string} documentId Active document id.
     * @returns {string}
     */
    static resolveSelectedKey(selectedPcbComponents, documentId) {
        return String(selectedPcbComponents?.[documentId] || '').trim()
    }

    /**
     * Resolves the PCB side declared by component metadata.
     * @param {object} component Component metadata.
     * @returns {'top' | 'bottom' | ''}
     */
    static resolveComponentSide(component) {
        const layerId = Number(
            component?.layerId ?? component?.layerCode ?? component?.sideCode
        )
        if (layerId === 32 || layerId === 34) return 'bottom'
        if (layerId === 1 || layerId === 33) return 'top'

        const text = PcbComponentSelectionModel.#componentSearchText(component)
        if (/\b(bottom|back)\b|\bb[._-]/.test(text)) return 'bottom'
        if (/\b(top|front)\b|\bf[._-]/.test(text)) return 'top'

        return ''
    }

    /**
     * Resolves the PCB side for one selected component key.
     * @param {object} documentModel PCB document model.
     * @param {string} componentKey Selected component key.
     * @returns {'top' | 'bottom' | ''}
     */
    static resolveSelectedComponentSide(documentModel, componentKey) {
        const record = PcbComponentSelectionModel.componentRecord(
            documentModel,
            componentKey
        )
        return record
            ? PcbComponentSelectionModel.resolveComponentSide(record.component)
            : ''
    }

    /**
     * Finds the component row that a key stands for.
     * @param {object} documentModel Document model.
     * @param {string} componentKey Component key.
     * @returns {{ component: object, index: number, key: string, reference: string } | null}
     */
    static componentRecord(documentModel, componentKey) {
        const key = String(componentKey || '').trim()
        if (!key) return null

        return PcbComponentSelectionModel.#findRecord(
            documentModel,
            (record) => record.key === key
        )
    }

    /**
     * Resolves a requested component to the key of one part. A request is a
     * key, the id of a part, or a reference as in links of earlier versions.
     * @param {object} documentModel Document model.
     * @param {string} requested Requested key, id, or reference.
     * @param {string} [currentKey] Selected key, preferred among parts that share the reference.
     * @returns {string} Component key, or the request when no part matches.
     */
    static resolveRequestedKey(documentModel, requested, currentKey = '') {
        const text = String(requested || '').trim()
        if (!text) return ''

        const exact = PcbComponentSelectionModel.componentRecord(
            documentModel,
            text
        )
        if (exact) return exact.key

        const current = PcbComponentSelectionModel.componentRecord(
            documentModel,
            currentKey
        )
        if (current?.reference === text) return current.key

        const match =
            PcbComponentSelectionModel.#findRecord(
                documentModel,
                (record) => record.component?.pcbComponentId === text
            ) ||
            PcbComponentSelectionModel.#findRecord(
                documentModel,
                (record) => record.reference === text
            )
        return match?.key || text
    }

    /**
     * Resolves the reference that a component key stands for.
     * @param {object} documentModel Document model.
     * @param {string} componentKey Component key.
     * @returns {string} Reference, or the key when no part matches.
     */
    static resolveReference(documentModel, componentKey) {
        return (
            PcbComponentSelectionModel.componentRecord(
                documentModel,
                componentKey
            )?.reference || String(componentKey || '').trim()
        )
    }

    /**
     * Tells whether several parts of a document share a reference.
     * @param {object} documentModel Document model.
     * @param {string} reference Component reference.
     * @returns {boolean}
     */
    static isSharedReference(documentModel, reference) {
        const keys = new Set()
        EcadDocumentComponents.resolve(documentModel).forEach(
            (component, index) => {
                if (
                    PcbComponentSelectionModel.resolveComponentReference(
                        component,
                        index
                    ) === reference
                ) {
                    keys.add(
                        PcbComponentSelectionModel.resolveComponentKey(
                            component,
                            index
                        )
                    )
                }
            }
        )
        return keys.size > 1
    }

    /**
     * Resolves the key under which another document knows a component. The
     * reference connects both, unless it names several parts in each of them.
     * @param {object} documentModel Document of the component.
     * @param {string} componentKey Component key in that document.
     * @param {object} otherModel Other document.
     * @param {string} [currentKey] Selected key in the other document.
     * @returns {string} Key in the other document, or an empty text.
     */
    static resolveCounterpartKey(
        documentModel,
        componentKey,
        otherModel,
        currentKey = ''
    ) {
        const reference = PcbComponentSelectionModel.resolveReference(
            documentModel,
            componentKey
        )
        const match = PcbComponentSelectionModel.#findRecord(
            otherModel,
            (record) => record.reference === reference
        )
        if (!match) return ''
        if (
            PcbComponentSelectionModel.isSharedReference(
                otherModel,
                reference
            ) &&
            PcbComponentSelectionModel.isSharedReference(
                documentModel,
                reference
            )
        ) {
            return ''
        }

        const current = PcbComponentSelectionModel.componentRecord(
            otherModel,
            currentKey
        )
        return current?.reference === reference ? current.key : match.key
    }

    /**
     * Applies one component selection to a selection map.
     * @param {{ [documentId: string]: string }} selectedPcbComponents Current map.
     * @param {string} documentId Target document id.
     * @param {string} componentKey Target component key.
     * @returns {{ [documentId: string]: string }}
     */
    static withSelection(selectedPcbComponents, documentId, componentKey) {
        const normalizedDocumentId = String(documentId || '').trim()
        const normalizedComponentKey = String(componentKey || '').trim()
        const next = PcbComponentSelectionModel.cloneMap(selectedPcbComponents)
        if (!normalizedDocumentId) {
            return next
        }

        if (normalizedComponentKey) {
            next[normalizedDocumentId] = normalizedComponentKey
            return next
        }

        delete next[normalizedDocumentId]
        return next
    }

    /**
     * Applies one component selection across compatible open documents. Every
     * document gets the key under which it knows the component itself.
     * @param {{ [documentId: string]: string }} selectedPcbComponents Current map.
     * @param {{ id: string, documentModel: any }[]} documents Open documents.
     * @param {string} documentId Target document id.
     * @param {string} componentKey Target component key.
     * @param {string} [clearKey] Previously selected key for deselection.
     * @returns {{ [documentId: string]: string }}
     */
    static withSessionSelection(
        selectedPcbComponents,
        documents,
        documentId,
        componentKey,
        clearKey = ''
    ) {
        const targetDocumentId = String(documentId || '').trim()
        const normalizedComponentKey = String(componentKey || '').trim()
        const normalizedClearKey = String(clearKey || '').trim()
        const next = PcbComponentSelectionModel.cloneMap(selectedPcbComponents)
        const targetModel = (documents || []).find(
            (entry) => String(entry?.id || '').trim() === targetDocumentId
        )?.documentModel

        if (!normalizedComponentKey) {
            const modelById = new Map(
                (documents || []).map((entry) => [
                    String(entry?.id || '').trim(),
                    entry?.documentModel
                ])
            )
            Object.keys(next).forEach((entryDocumentId) => {
                if (
                    entryDocumentId === targetDocumentId ||
                    next[entryDocumentId] === normalizedClearKey ||
                    (normalizedClearKey &&
                        PcbComponentSelectionModel.resolveCounterpartKey(
                            targetModel,
                            normalizedClearKey,
                            modelById.get(entryDocumentId),
                            next[entryDocumentId]
                        ) === next[entryDocumentId])
                ) {
                    delete next[entryDocumentId]
                }
            })
            return next
        }

        const targetKey = PcbComponentSelectionModel.resolveRequestedKey(
            targetModel,
            normalizedComponentKey,
            next[targetDocumentId]
        )
        for (const entry of documents || []) {
            const entryDocumentId = String(entry?.id || '').trim()
            if (!entryDocumentId) continue

            const key =
                entryDocumentId === targetDocumentId
                    ? targetKey
                    : PcbComponentSelectionModel.resolveCounterpartKey(
                          targetModel,
                          targetKey,
                          entry?.documentModel,
                          next[entryDocumentId]
                      )
            if (key) next[entryDocumentId] = key
        }

        return next
    }

    /**
     * Clones a selected-component map.
     * @param {{ [documentId: string]: string }} selectedPcbComponents Selection map.
     * @returns {{ [documentId: string]: string }}
     */
    static cloneMap(selectedPcbComponents) {
        return Object.fromEntries(
            Object.entries(selectedPcbComponents || {})
                .map(([documentId, componentKey]) => [
                    String(documentId || '').trim(),
                    String(componentKey || '').trim()
                ])
                .filter(([documentId, componentKey]) =>
                    Boolean(documentId && componentKey)
                )
        )
    }

    /**
     * Returns true when a document contains the requested component.
     * @param {any} documentModel Document model.
     * @param {string} componentKey Component key, id, or reference.
     * @returns {boolean}
     */
    static documentHasComponentKey(documentModel, componentKey) {
        return Boolean(
            PcbComponentSelectionModel.componentRecord(
                documentModel,
                PcbComponentSelectionModel.resolveRequestedKey(
                    documentModel,
                    componentKey
                )
            )
        )
    }

    /**
     * Returns true when another document holds a component of this one, or is
     * the same document.
     * @param {object} documentModel Document of the component.
     * @param {string} componentKey Component key in that document.
     * @param {object} otherModel Other document.
     * @returns {boolean}
     */
    static documentsShareComponent(documentModel, componentKey, otherModel) {
        return Boolean(
            documentModel === otherModel
                ? PcbComponentSelectionModel.componentRecord(
                      documentModel,
                      componentKey
                  )
                : PcbComponentSelectionModel.resolveCounterpartKey(
                      documentModel,
                      componentKey,
                      otherModel
                  )
        )
    }

    /**
     * Finds the first component row that meets a condition.
     * @param {object} documentModel Document model.
     * @param {(record: { component: object, index: number, key: string, reference: string }) => boolean} matches Condition.
     * @returns {{ component: object, index: number, key: string, reference: string } | null}
     */
    static #findRecord(documentModel, matches) {
        const components = EcadDocumentComponents.resolve(documentModel)
        for (let index = 0; index < components.length; index += 1) {
            const component = components[index]
            const record = {
                component,
                index,
                key: PcbComponentSelectionModel.resolveComponentKey(
                    component,
                    index
                ),
                reference: PcbComponentSelectionModel.resolveComponentReference(
                    component,
                    index
                )
            }
            if (matches(record)) return record
        }
        return null
    }

    /**
     * Builds normalized search text for component metadata classification.
     * @param {object | null} component Component metadata.
     * @returns {string}
     */
    static #componentSearchText(component) {
        return [component?.layer, component?.side, component?.layerName]
            .filter((value) => value !== undefined && value !== null)
            .join(' ')
            .toLowerCase()
    }
}
