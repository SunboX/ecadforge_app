import { FakePartDocuments } from './FakePartDocuments.mjs'

/**
 * Writes fake KiCad boards and sheets whose nets have names that CircuitJSON
 * does not allow. Some of these names become alike there, some become the name
 * of another net, and some lose all of their characters.
 */
export class FakeNetBoards {
    /** Names of the nets, in the order of the board. */
    static NAMES = Object.freeze([
        'GND',
        '/A-B',
        '/A_B',
        '/A+B',
        '+3V3',
        '/~{RESET}',
        '/RESET',
        '/Reset',
        '/BUS[0]',
        '/BUS{1}',
        '/A{slash}B',
        'Net-(R1-Pad1)',
        'N$1',
        'A&B <1>',
        '/Q"x"',
        "/IT'S",
        '5V',
        '/5V',
        '/Größe',
        '/日本',
        '/***',
        '/+',
        '/sub/X',
        '/X',
        'X',
        '/a b',
        'NET'
    ])

    /** Horizontal places of the copper that each net has in its own row. */
    static PLACES = Object.freeze({ track: 55, via: 65, pad: 75, area: 85 })

    /** Horizontal places of both edges of the board. */
    static EDGES = Object.freeze([40, 110])

    /**
     * Returns the vertical place of the copper of a net.
     * @param {number} index Place of the net in the list of names.
     * @returns {number}
     */
    static rowOf(index) {
        return 50 + index * 3
    }

    /**
     * Writes a board with a track and an area on both sides, a via, and a part
     * with one pad for each net.
     * @param {string[]} [names] Names of the nets.
     * @returns {string}
     */
    static board(names = FakeNetBoards.NAMES) {
        const { track, via, pad, area } = FakeNetBoards.PLACES
        const parts = names.map((name, index) =>
            FakePartDocuments.footprint({
                reference: `TP${index + 1}`,
                x: pad,
                y: FakeNetBoards.rowOf(index),
                pads: [['1', 0, 0, 0, 1, 1]]
            }).replace(
                /\(pad "1" [^]*?\(layers [^)]*\)/u,
                (node) => `${node} (net ${index + 1} ${quote(name)})`
            )
        )
        const copper = names.flatMap((name, index) => {
            const y = FakeNetBoards.rowOf(index)
            const net = `(net ${index + 1})`
            return [
                `(net ${index + 1} ${quote(name)})`,
                `(via (at ${via} ${y}) (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") ${net})`,
                ...['F.Cu', 'B.Cu'].flatMap((layer) => {
                    const corners = `(pts (xy ${area - 3} ${y - 1}) (xy ${area + 3} ${y - 1})
                        (xy ${area + 3} ${y + 1}) (xy ${area - 3} ${y + 1}))`
                    return [
                        `(segment (start ${track - 3} ${y}) (end ${track + 3} ${y}) (width 0.25) (layer "${layer}") ${net})`,
                        `(zone ${net} (net_name ${quote(name)}) (layer "${layer}") (hatch edge 0.5)
                            (connect_pads (clearance 0.2)) (min_thickness 0.2) (fill yes)
                            (polygon ${corners}) (filled_polygon (layer "${layer}") ${corners}))`
                    ]
                })
            ]
        })
        return FakePartDocuments.board(parts).replace(
            /\)\s*$/u,
            () => `(net 0 "") ${copper.join('\n')})`
        )
    }

    /**
     * Writes a sheet with one named wire for each net.
     * @param {string[]} names Texts of the labels.
     * @returns {string}
     */
    static sheet(names) {
        const wires = names.map((name, index) => {
            const y = 25.4 + index * 5.08
            return `(wire (pts (xy 50.8 ${y}) (xy 76.2 ${y})) (stroke (width 0) (type default))
                (uuid "00000000-0000-4000-8000-0000000010${String(index).padStart(2, '0')}"))
                (label ${quote(name)} (at 50.8 ${y} 0) (effects (font (size 1.27 1.27)))
                (uuid "00000000-0000-4000-8000-0000000020${String(index).padStart(2, '0')}"))`
        })
        return FakePartDocuments.sheet([]).replace(
            /\)\s*$/u,
            () => `${wires.join('\n')})`
        )
    }
}

/**
 * Writes a text of a KiCad file.
 * @param {string} text Text.
 * @returns {string}
 */
function quote(text) {
    return `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}
