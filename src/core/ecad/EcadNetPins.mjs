import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { FrozenDocumentCache } from '../FrozenDocumentCache.mjs'
import { NetNameIndex } from '../NetNameIndex.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadPartFacts } from './EcadPartFacts.mjs'

/**
 * A pin of a sheet or a pad of a board.
 * @typedef {object} NetPin
 * @property {string} reference Reference of the part.
 * @property {string} number Number of the pin or pad.
 */

/**
 * Lists the pins that the nets of a document connect. Boards and sheets number
 * the pins of a part in the same way, whatever they call the net.
 */
export class EcadNetPins {
    /** @type {FrozenDocumentCache} */
    static #documents = new FrozenDocumentCache()

    /** @type {Map<string, NetPin[]>} Pins by net key. */
    #pins = new Map()

    /** @type {Map<string, Set<string>>} Net keys by pin. */
    #keys = new Map()

    /** @type {Map<string, Set<string>>} Net keys by pin in the further uses of the sheet. */
    #furtherKeys = new Map()

    /**
     * Returns the pins of the nets of a document.
     * @param {object} documentModel Document. One without CircuitJSON has none.
     * @returns {EcadNetPins}
     */
    static of(documentModel) {
        return EcadNetPins.#documents.resolve(
            documentModel,
            () => new EcadNetPins(documentModel)
        )
    }

    /**
     * @param {object} documentModel Document.
     */
    constructor(documentModel) {
        if (!EcadFormatRegistry.isCircuitJsonDocument(documentModel)) return

        const rows =
            EcadFormatRegistry.circuitJsonElementsForDocument(documentModel)
        const keys = EcadNetPins.#texts(rows, 'source_net')
        const references = EcadNetPins.#texts(rows, 'source_component')
        const netIdsByPort = EcadNetPins.#netIdsByPort(rows)
        for (const row of rows) {
            if (row?.type !== 'source_port') continue

            const reference = references.get(row.source_component_id)
            const number = EcadPartFacts.pinNumber(row)
            if (!reference || !number) continue

            for (const id of netIdsByPort.get(row.source_port_id) || []) {
                const key = keys.get(id)
                if (key) this.#add(key, { reference, number })
            }
        }
        this.#addFurtherUses(documentModel, rows)
    }

    /**
     * Returns the pins of a net that the document shows.
     * @param {string} key Net key.
     * @returns {NetPin[]}
     */
    pinsOf(key) {
        return this.#pins.get(key) || []
    }

    /**
     * Returns the nets that connect a pin. Several parts may share a reference,
     * so that one pin can belong to more than one net.
     * @param {NetPin} pin Pin, also one of another document.
     * @returns {Iterable<string>} Net keys.
     */
    keysAt(pin) {
        return this.#keys.get(EcadNetPins.#pinKey(pin)) || []
    }

    /**
     * Returns the nets that connect a pin where a design shows the sheet again.
     * There, the symbols stand for parts that the sheet does not name.
     * @param {NetPin} pin Pin of another document.
     * @returns {Iterable<string>} Net keys.
     */
    keysOfFurtherUsesAt(pin) {
        return this.#furtherKeys.get(EcadNetPins.#pinKey(pin)) || []
    }

    /**
     * Adds a pin to a net.
     * @param {string} key Net key.
     * @param {NetPin} pin Pin.
     * @returns {void}
     */
    #add(key, pin) {
        if (!EcadNetPins.#connect(this.#keys, key, pin)) return

        if (!this.#pins.has(key)) this.#pins.set(key, [])
        this.#pins.get(key).push(pin)
    }

    /**
     * Adds the pins of the parts that the symbols of a KiCad sheet stand for in
     * further uses of the sheet. The file may also hold uses of other projects,
     * which do not count.
     * @param {object} documentModel Document.
     * @param {object[]} rows CircuitJSON rows.
     * @returns {void}
     */
    #addFurtherUses(documentModel, rows) {
        const schematic =
            KicadExtensionResolver.nativeModel(documentModel)?.schematic
        const references = new Map()
        for (const { ownerIndex, designator, uses } of schematic?.components ||
            []) {
            if (!uses) continue
            const shown = uses.find(({ reference }) => reference === designator)
            references.set(
                ownerIndex,
                uses
                    .filter(
                        ({ project, reference }) =>
                            project === shown?.project &&
                            reference !== designator
                    )
                    .map(({ reference }) => reference)
            )
        }
        if (!references.size) return

        const names = new NetNameIndex(
            rows
                .filter((row) => row?.type === 'source_net')
                .map((row) => ({
                    key: String(row.name ?? '').trim(),
                    rawName: String(row.raw_name ?? '').trim()
                }))
        )
        for (const net of schematic.nets || []) {
            const key = names.keyOfRawName(net.name) || names.find(net.name)
            if (!key) continue
            for (const { ownerIndex, designator: number } of net.pins || []) {
                for (const reference of references.get(ownerIndex) || []) {
                    EcadNetPins.#connect(this.#furtherKeys, key, {
                        reference,
                        number
                    })
                }
            }
        }
    }

    /**
     * Notes that a net connects a pin.
     * @param {Map<string, Set<string>>} keysByPin Net keys by pin.
     * @param {string} key Net key.
     * @param {NetPin} pin Pin.
     * @returns {boolean} False when that was known.
     */
    static #connect(keysByPin, key, pin) {
        const pinKey = EcadNetPins.#pinKey(pin)
        const keys = keysByPin.get(pinKey) || new Set()
        if (keys.has(key)) return false

        keysByPin.set(pinKey, keys.add(key))
        return true
    }

    /**
     * Collects the nets of all ports. Some documents state the net at the port,
     * some at the pad on the board, and some connect both through a trace.
     * @param {object[]} rows CircuitJSON rows.
     * @returns {Map<string, Set<string>>} Ids of nets by the id of the port.
     */
    static #netIdsByPort(rows) {
        const netIds = new Map()
        const connect = (portId, ids) => {
            if (!portId) return
            if (!netIds.has(portId)) netIds.set(portId, new Set())
            for (const id of ids) netIds.get(portId).add(id)
        }
        const portIds = new Map(
            rows
                .filter((row) => row?.type === 'pcb_port')
                .map((row) => [row.pcb_port_id, row.source_port_id])
        )
        for (const row of rows) {
            if (row?.type === 'source_port') {
                connect(row.source_port_id, row.connected_source_net_ids || [])
            } else if (row?.type === 'source_trace') {
                for (const portId of row.connected_source_port_ids || []) {
                    connect(portId, row.connected_source_net_ids || [])
                }
            } else if (row?.pcb_port_id && row.source_net_id) {
                connect(portIds.get(row.pcb_port_id), [row.source_net_id])
            }
        }
        return netIds
    }

    /**
     * Collects the names of rows by their ids.
     * @param {object[]} rows CircuitJSON rows.
     * @param {'source_net' | 'source_component'} type Type of the rows.
     * @returns {Map<string, string>}
     */
    static #texts(rows, type) {
        return new Map(
            rows
                .filter((row) => row?.type === type)
                .map((row) => [
                    row[type + '_id'],
                    String(row.name ?? '').trim()
                ])
        )
    }

    /**
     * Returns the text that a pin has in every document.
     * @param {NetPin} pin Pin.
     * @returns {string}
     */
    static #pinKey({ reference, number }) {
        return JSON.stringify([reference, number])
    }
}
