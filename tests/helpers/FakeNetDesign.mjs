import { FakeDesign } from './FakeDesign.mjs'
import { FakePartDocuments } from './FakePartDocuments.mjs'

/** Places of the pins on a sheet, as `FakeDesign` draws them. */
const PIN = Object.freeze({ left: 17.78, top: 63.5, part: 25.4, row: 2.54 })

/**
 * Writes the KiCad board and the KiCad sheet of a made-up design with nets. A
 * wire on the sheet joins the pins of one number, and only some have a name.
 *
 * @typedef {object} FakeWire
 * @property {string} pin Number of the joined pins, from 1 on.
 * @property {number[]} parts Places of the first and the last joined part or sheet symbol.
 * @property {string} [name] Text of the label.
 * @property {string} [port] Text of the hierarchical label, which leads to the sheet above.
 */

/**
 * A symbol for another sheet, which takes the place of a part. Its entries lie
 * where a part has its pins.
 * @typedef {object} FakeSheetSymbol
 * @property {number} place Place in the row of parts.
 * @property {string} name Name of the sheet.
 * @property {string} file File of the sheet.
 * @property {Record<string, string>} entries Names of the entries by the number of the pin.
 */
export class FakeNetDesign {
    /**
     * Writes the board.
     * @param {import('./FakeDesign.mjs').FakePart[]} parts Parts of the design.
     * @param {Record<string, string[]>} nets Pads such as `R1.2` by the name of their net.
     * @returns {string}
     */
    static board(parts, nets) {
        const names = Object.keys(nets)
        const netOf = (pad) =>
            names.findIndex((name) => nets[name].includes(pad))
        const [head, ...footprints] =
            FakeDesign.board(parts).split(/(?=\(footprint )/u)
        const connected = footprints.map((footprint, place) =>
            footprint.replace(
                /\(pad "([^"]+)" smd [^]*?\(layers [^)]*\)/gu,
                (pad, number) => {
                    const index = netOf(`${parts[place].reference}.${number}`)
                    return index < 0
                        ? pad
                        : `${pad} (net ${index + 1} "${names[index]}")`
                }
            )
        )
        const declared = names
            .map((name, index) => `(net ${index + 1} "${name}")`)
            .join(' ')
        return `${head}(net 0 "") ${declared} ${connected.join('')}`
    }

    /**
     * Writes the sheet.
     * @param {import('./FakeDesign.mjs').FakePart[]} parts Parts of the design.
     * @param {FakeWire[]} wires Wires.
     * @param {FakeSheetSymbol[]} [symbols] Symbols for other sheets.
     * @returns {string}
     */
    static sheet(parts, wires, symbols = []) {
        const rowOf = (pin) => PIN.top + PIN.row * (Number(pin) - 1)
        const nodes = wires.map(
            ({ pin, parts: [first, last], name, port }, index) => {
                const y = rowOf(pin)
                const [start, end] = [first, last].map(
                    (place) => PIN.left + PIN.part * place
                )
                const id = String(index).padStart(2, '0')
                const label = name
                    ? `(label "${name}" (at ${start} ${y} 0) (effects (font (size 1.27 1.27)))
                    (uuid "00000000-0000-4000-8000-0000000020${id}"))`
                    : ''
                const exit = port
                    ? `(hierarchical_label "${port}" (shape input) (at ${end} ${y} 0) (effects (font (size 1.27 1.27)))
                    (uuid "00000000-0000-4000-8000-0000000030${id}"))`
                    : ''
                return `(wire (pts (xy ${start} ${y}) (xy ${end} ${y})) (stroke (width 0) (type default))
                (uuid "00000000-0000-4000-8000-0000000010${id}")) ${label} ${exit}`
            }
        )
        const sheets = symbols.map(({ place, name, file, entries }, index) => {
            const x = PIN.left + PIN.part * place
            const id = String(index).padStart(2, '0')
            const symbolId = FakeNetDesign.symbolId(index)
            const pins = Object.entries(entries).map(
                ([
                    pin,
                    text
                ]) => `(pin "${text}" input (at ${x} ${rowOf(pin)} 180)
                    (effects (font (size 1.27 1.27))) (uuid "00000000-0000-4000-8000-0000005${id}00${pin}"))`
            )
            return `(sheet (at ${x} ${PIN.top - PIN.row}) (size 12.7 25.4) (stroke (width 0.1524) (type solid))
                (fill (color 0 0 0 0)) (uuid "${symbolId}")
                (property "Sheetname" "${name}" (at ${x} 50 0) (effects (font (size 1.27 1.27))))
                (property "Sheetfile" "${file}" (at ${x} 90 0) (effects (font (size 1.27 1.27))))
                ${pins.join('\n')})`
        })
        return FakeDesign.sheet(parts).replace(
            /\)\s*$/u,
            () => `${[...nodes, ...sheets].join('\n')})`
        )
    }

    /**
     * Gives a sheet an identifier of its own, which the paths of its uses name.
     * @param {string} sheet Sheet.
     * @param {string} id Identifier.
     * @returns {string}
     */
    static withId(sheet, id) {
        return sheet.replace(/\(uuid "[^"]*"\)/u, `(uuid "${id}")`)
    }

    /**
     * Returns the identifier of a symbol for another sheet.
     * @param {number} index Number of the symbol on its sheet, from 0 on.
     * @returns {string}
     */
    static symbolId(index) {
        return `00000000-0000-4000-8000-0000000040${String(index).padStart(2, '0')}`
    }

    /**
     * Opens files the way the app does, all at once.
     * @param {Record<string, string | Uint8Array>} files Contents by their path.
     * @returns {Promise<{ id: string, documentModel: object }[]>} Documents, with the path as the id.
     */
    static async open(files) {
        const documents = await FakePartDocuments.open(files)
        return documents.map(({ documentModel }) => ({
            id: documentModel.source.fileName,
            documentModel
        }))
    }
}
