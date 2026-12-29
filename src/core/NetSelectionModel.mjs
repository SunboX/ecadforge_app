import { EcadFormatRegistry } from './ecad/EcadFormatRegistry.mjs'
import { EcadPcbPrimitives } from './ecad/EcadPcbPrimitives.mjs'
import { EcadSessionNets } from './ecad/EcadSessionNets.mjs'
import { FrozenDocumentCache } from './FrozenDocumentCache.mjs'
import { NetNameIndex } from './NetNameIndex.mjs'

/**
 * Resolves schematic and PCB net selection state shared by sidebar and views.
 * The state holds the key of a net, which is its name in the document. The file
 * may name the net in another way, see `NetNameIndex`.
 */
export class NetSelectionModel {
    /** @type {FrozenDocumentCache} Nets by name, which every click on a net needs for each open document. */
    static #nets = new FrozenDocumentCache()

    /** @type {FrozenDocumentCache} Nets by name that the rows of a document declare. */
    static #declaredNets = new FrozenDocumentCache()

    /**
     * Returns a stable net key for state and DOM events.
     * @param {any} net Net metadata or net name.
     * @param {number} index Net index.
     * @returns {string}
     */
    static resolveNetKey(net, index = 0) {
        if (typeof net === 'string') {
            return String(net || '').trim()
        }

        return String(
            net?.name ??
                net?.netName ??
                net?.net ??
                net?.label ??
                net?.net_name ??
                'Net ' + (index + 1)
        ).trim()
    }

    /**
     * Resolves the selected net key for one document.
     * @param {{ [documentId: string]: string }} selectedNets Selection map.
     * @param {string} documentId Active document id.
     * @returns {string}
     */
    static resolveSelectedKey(selectedNets, documentId) {
        return String(selectedNets?.[documentId] || '').trim()
    }

    /**
     * Applies one net selection to a selection map.
     * @param {{ [documentId: string]: string }} selectedNets Current map.
     * @param {string} documentId Target document id.
     * @param {string} netName Target net name.
     * @returns {{ [documentId: string]: string }}
     */
    static withSelection(selectedNets, documentId, netName) {
        const normalizedDocumentId = String(documentId || '').trim()
        const normalizedNetName = String(netName || '').trim()
        const next = NetSelectionModel.cloneMap(selectedNets)
        if (!normalizedDocumentId) {
            return next
        }

        if (normalizedNetName) {
            next[normalizedDocumentId] = normalizedNetName
            return next
        }

        delete next[normalizedDocumentId]
        return next
    }

    /**
     * Applies one net selection across compatible open documents.
     * @param {{ [documentId: string]: string }} selectedNets Current map.
     * @param {{ id: string, documentModel: any }[]} documents Open documents.
     * @param {string} documentId Target document id.
     * @param {string} netName Key of the net in the target document, or another name of it.
     * @param {string} [clearKey] Previously selected key for deselection.
     * @returns {{ [documentId: string]: string }}
     */
    static withSessionSelection(
        selectedNets,
        documents,
        documentId,
        netName,
        clearKey = ''
    ) {
        const targetDocumentId = String(documentId || '').trim()
        const normalizedNetName = String(netName || '').trim()
        const next = NetSelectionModel.cloneMap(selectedNets)
        const entries = (documents || [])
            .map((entry) => ({
                id: String(entry?.id || '').trim(),
                documentModel: entry?.documentModel,
                opening: entry?.opening,
                names: NetSelectionModel.#resolveNets(entry?.documentModel)
            }))
            .filter(({ id }) => id)
        const target = entries.find(({ id }) => id === targetDocumentId) || {
            documentModel: null,
            names: new NetNameIndex([])
        }
        const nets = new EcadSessionNets(entries)

        if (!normalizedNetName) {
            const clearedKey = String(clearKey || '').trim()
            delete next[targetDocumentId]
            if (!clearedKey) return next

            const counterparts = nets.counterparts(target, clearedKey)
            for (const entry of entries) {
                const key = next[entry.id]
                // Several nets may have one counterpart, so that both
                // directions count.
                if (
                    key &&
                    (counterparts.get(entry) === key ||
                        nets.counterparts(entry, key).get(target) ===
                            clearedKey)
                ) {
                    delete next[entry.id]
                }
            }
            return next
        }

        const key = target.names.find(normalizedNetName) || normalizedNetName
        const counterparts = nets.counterparts(target, key).set(target, key)
        for (const entry of entries) {
            const compatibleKey = counterparts.get(entry)
            if (compatibleKey) next[entry.id] = compatibleKey
            else delete next[entry.id]
        }
        return next
    }

    /**
     * Clones a selected-net map.
     * @param {{ [documentId: string]: string }} selectedNets Selection map.
     * @returns {{ [documentId: string]: string }}
     */
    static cloneMap(selectedNets) {
        return Object.fromEntries(
            Object.entries(selectedNets || {})
                .map(([documentId, netName]) => [
                    String(documentId || '').trim(),
                    String(netName || '').trim()
                ])
                .filter(([documentId, netName]) =>
                    Boolean(documentId && netName)
                )
        )
    }

    /**
     * Returns net names present in known document model locations.
     * @param {any} documentModel Document model.
     * @returns {string[]}
     */
    static resolveDocumentNetNames(documentModel) {
        return NetSelectionModel.#resolveNets(documentModel).keys
    }

    /**
     * Returns the nets that the rows of a document declare, by name. Only these
     * rows know how the file names a net. A drawing needs no more, so that it
     * does not wait until the shapes of a large board are prepared.
     * @param {any} documentModel Document model.
     * @returns {NetNameIndex}
     */
    static resolveDeclaredNets(documentModel) {
        return NetSelectionModel.#declaredNets.resolve(
            documentModel,
            () =>
                new NetNameIndex(
                    NetSelectionModel.#collectDeclared(documentModel)
                )
        )
    }

    /**
     * Returns true when a document contains the requested net.
     * @param {any} documentModel Document model.
     * @param {string} netName Net key, or another name of the net.
     * @returns {boolean}
     */
    static documentHasNetKey(documentModel, netName) {
        return Boolean(
            NetSelectionModel.resolveDocumentNetKey(documentModel, netName)
        )
    }

    /**
     * Resolves the document-local net key that matches a requested net name.
     * @param {any} documentModel Document model.
     * @param {string} netName Net key, or another name of the net.
     * @returns {string}
     */
    static resolveDocumentNetKey(documentModel, netName) {
        const normalized = String(netName || '').trim()
        if (!normalized) return ''

        return NetSelectionModel.#resolveNets(documentModel).find(normalized)
    }

    /**
     * Returns the nets from all places of a document, by name.
     * @param {any} documentModel Document model.
     * @returns {NetNameIndex}
     */
    static #resolveNets(documentModel) {
        return NetSelectionModel.#nets.resolve(
            documentModel,
            () =>
                new NetNameIndex([
                    ...NetSelectionModel.#collectDeclared(documentModel),
                    ...[
                        ...NetSelectionModel.#primitiveNetNames(documentModel),
                        ...NetSelectionModel.#interactionPrimitiveNetNames(
                            documentModel
                        )
                    ].map((key) => ({ key }))
                ])
        )
    }

    /**
     * Returns declared nets from schematic and PCB net arrays. A canonical net
     * states the name in its file where that differs.
     * @param {any} documentModel Document model.
     * @returns {{ key: string, rawName: string }[]}
     */
    static #collectDeclared(documentModel) {
        return [
            ...EcadFormatRegistry.circuitJsonElementsForDocument(
                documentModel
            ).filter(
                (element) =>
                    element?.type === 'source_net' ||
                    element?.type === 'pcb_net'
            ),
            ...(Array.isArray(documentModel?.nets) ? documentModel.nets : []),
            ...(Array.isArray(documentModel?.schematic?.nets)
                ? documentModel.schematic.nets
                : []),
            ...(Array.isArray(documentModel?.pcb?.nets)
                ? documentModel.pcb.nets
                : [])
        ].map((net, index) => ({
            key: NetSelectionModel.resolveNetKey(net, index),
            rawName: String(net?.raw_name || '').trim()
        }))
    }

    /**
     * Returns net names from routed PCB primitive metadata.
     * @param {any} documentModel Document model.
     * @returns {string[]}
     */
    static #primitiveNetNames(documentModel) {
        const pcb = documentModel?.pcb || {}
        const collections = [
            pcb.tracks,
            pcb.arcs,
            pcb.vias,
            pcb.pads,
            pcb.fills,
            pcb.regions,
            pcb.polygons,
            pcb.zones
        ]

        return collections
            .flatMap((items) => (Array.isArray(items) ? items : []))
            .map((item) => NetSelectionModel.#primitiveNetName(item))
            .filter(Boolean)
    }

    /**
     * Returns net names from the shared PCB primitive model.
     * @param {any} documentModel Document model.
     * @returns {string[]}
     */
    static #interactionPrimitiveNetNames(documentModel) {
        try {
            return EcadPcbPrimitives.resolveNets(documentModel).map(
                (net, index) => NetSelectionModel.resolveNetKey(net, index)
            )
        } catch (_error) {
            return []
        }
    }

    /**
     * Returns one primitive's net name.
     * @param {any} primitive PCB primitive.
     * @returns {string}
     */
    static #primitiveNetName(primitive) {
        return String(
            primitive?.netName ??
                primitive?.net ??
                primitive?.name ??
                primitive?.label ??
                primitive?.net_name ??
                ''
        ).trim()
    }
}
