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
 * @property {number[]} parts Places of the first and the last joined part.
 * @property {string} [name] Text of the label.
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
     * @returns {string}
     */
    static sheet(parts, wires) {
        const nodes = wires.map(
            ({ pin, parts: [first, last], name }, index) => {
                const y = PIN.top + PIN.row * (Number(pin) - 1)
                const [start, end] = [first, last].map(
                    (place) => PIN.left + PIN.part * place
                )
                const id = String(index).padStart(2, '0')
                const label = name
                    ? `(label "${name}" (at ${start} ${y} 0) (effects (font (size 1.27 1.27)))
                    (uuid "00000000-0000-4000-8000-0000000020${id}"))`
                    : ''
                return `(wire (pts (xy ${start} ${y}) (xy ${end} ${y})) (stroke (width 0) (type default))
                (uuid "00000000-0000-4000-8000-0000000010${id}")) ${label}`
            }
        )
        return FakeDesign.sheet(parts).replace(
            /\)\s*$/u,
            () => `${nodes.join('\n')})`
        )
    }

    /**
     * Opens files the way the app does.
     * @param {Record<string, string>} files Contents by their path.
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
