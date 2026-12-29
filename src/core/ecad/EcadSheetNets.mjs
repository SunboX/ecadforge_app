import { AltiumExtensionResolver } from 'altium-toolkit/extensions'
import { KicadExtensionResolver } from 'kicad-toolkit/extensions'
import { FrozenDocumentCache } from '../FrozenDocumentCache.mjs'

/**
 * A sheet symbol and the nets that enter it.
 * @typedef {object} SheetSymbolNets
 * @property {string} fileName File of the drawing that the symbol stands for.
 * @property {boolean} isRepeated Whether the symbol stands for several copies.
 * @property {Map<string, Set<string>>} nets Names of nets by the name of the sheet entry.
 */

/**
 * Lists the nets that leave a drawing: through the entries of its sheet symbols
 * into the drawings below it, and through its ports into the drawing above it.
 * An entry and a port with the same name belong together.
 */
export class EcadSheetNets {
    /** @type {FrozenDocumentCache} */
    static #documents = new FrozenDocumentCache()

    /** @type {SheetSymbolNets[]} */
    #symbols = []

    /** @type {Map<string, Set<string>>} Names of nets by the name of the port. */
    #ports = new Map()

    /**
     * Returns the nets that leave a drawing.
     * @param {object} documentModel Document. One without sheets has none.
     * @returns {EcadSheetNets}
     */
    static of(documentModel) {
        return EcadSheetNets.#documents.resolve(
            documentModel,
            () => new EcadSheetNets(documentModel)
        )
    }

    /**
     * @param {object} documentModel Document.
     */
    constructor(documentModel) {
        const altium = AltiumExtensionResolver.nativeModel(documentModel)
        if (altium?.schematic) {
            this.#readAltium(altium.schematic)
            return
        }
        const kicad = KicadExtensionResolver.nativeModel(documentModel)
        if (kicad?.schematic) this.#readKicad(kicad.schematic)
    }

    /**
     * Returns the sheet symbols of the drawing.
     * @returns {readonly SheetSymbolNets[]}
     */
    get symbols() {
        return this.#symbols
    }

    /**
     * Returns the names of the nets that reach the ports, by port.
     * @returns {ReadonlyMap<string, Set<string>>}
     */
    get ports() {
        return this.#ports
    }

    /**
     * Reads the sheet of an Altium design. The entries of one symbol share an
     * owner, which the symbol does not state. They lie on its outline.
     * @param {object} schematic Sheet.
     * @returns {void}
     */
    #readAltium(schematic) {
        const nets = schematic.nets || []
        const owners = new Map()
        for (const entry of schematic.sheetEntries || []) {
            if (!owners.has(entry.ownerIndex)) owners.set(entry.ownerIndex, [])
            owners.get(entry.ownerIndex).push(entry)
        }
        const ownerOf = (symbol) =>
            [...owners].find(([, entries]) =>
                entries.every((entry) =>
                    EcadSheetNets.#isOnOutline(entry, symbol)
                )
            )?.[0]
        for (const symbol of schematic.sheetSymbols || []) {
            const owner = ownerOf(symbol)
            this.#symbols.push({
                fileName: String(symbol.fileName || ''),
                isRepeated: /^\s*repeat\s*\(/iu.test(symbol.name || ''),
                nets: EcadSheetNets.#netsByName(nets, (net) =>
                    (net.sheetEntries || [])
                        .filter(
                            ({ ownerIndex }) =>
                                owner !== undefined && ownerIndex === owner
                        )
                        .map(({ name }) => EcadSheetNets.#altiumName(name))
                )
            })
        }
        this.#ports = EcadSheetNets.#netsByName(nets, (net) =>
            (net.ports || []).map(({ name }) => EcadSheetNets.#altiumName(name))
        )
    }

    /**
     * Reads the sheet of a KiCad design. Hierarchical labels are its ports.
     * @param {object} schematic Sheet.
     * @returns {void}
     */
    #readKicad(schematic) {
        const nets = schematic.nets || []
        for (const symbol of schematic.sheetSymbols || []) {
            this.#symbols.push({
                fileName: String(symbol.fileName || ''),
                isRepeated: false,
                nets: EcadSheetNets.#netsByName(nets, (net) =>
                    (net.sheetEntries || [])
                        .filter(
                            ({ ownerIndex }) => ownerIndex === symbol.ownerIndex
                        )
                        .map(({ name }) => name)
                )
            })
        }
        this.#ports = EcadSheetNets.#netsByName(nets, (net) =>
            (net.labels || [])
                .filter(({ labelKind }) => labelKind === 'hierarchical')
                .map(({ text }) => text)
        )
    }

    /**
     * Collects nets by the names that lead to them.
     * @param {object[]} nets Nets of the drawing.
     * @param {(net: object) => string[]} namesOf Returns the names of a net.
     * @returns {Map<string, Set<string>>} Names of nets.
     */
    static #netsByName(nets, namesOf) {
        const found = new Map()
        for (const net of nets) {
            for (const name of namesOf(net)) {
                if (!name) continue
                if (!found.has(name)) found.set(name, new Set())
                found.get(name).add(String(net.name || '').trim())
            }
        }
        return found
    }

    /**
     * Writes an Altium name in the way that entries and ports share. Capitals
     * make no difference there, and backslashes only draw a line above it.
     * @param {string} name Name of an entry or a port.
     * @returns {string}
     */
    static #altiumName(name) {
        return String(name || '')
            .replaceAll('\\', '')
            .trim()
            .toLowerCase()
    }

    /**
     * Tells whether an entry lies on the outline of a sheet symbol.
     * @param {{ x: number, y: number }} entry Sheet entry.
     * @param {{ x: number, y: number, width: number, height: number }} symbol Symbol with its upper left corner, where y grows upwards.
     * @returns {boolean}
     */
    static #isOnOutline({ x, y }, symbol) {
        const right = symbol.x + symbol.width
        const bottom = symbol.y - symbol.height
        const isWithin =
            x >= symbol.x && x <= right && y >= bottom && y <= symbol.y
        return (
            isWithin &&
            (x === symbol.x || x === right || y === bottom || y === symbol.y)
        )
    }
}
