import { FakePartDocuments } from './FakePartDocuments.mjs'

const HIDDEN = '(effects (font (size 1.27 1.27)) (hide yes))'

/**
 * Writes the KiCad board and the KiCad sheet of a made-up design. One short
 * list states the parts of both, so that a test names only what matters.
 *
 * @typedef {object} FakePart
 * @property {string} reference Reference on the board and on the sheet.
 * @property {string} [symbol] Name of the symbol.
 * @property {string} [id] Identifier of the symbol, which the board names as well.
 * @property {string} [value] Value of the part.
 * @property {string} [footprint] Name of the footprint.
 * @property {string[]} [pins] Numbers of the pins.
 * @property {[string, string, string?][]} [uses] Project, reference, and path of every use. Without a path, no open sheet leads there.
 * @property {string[]} [pads] Numbers of the pads, by default those of the pins.
 */
export class FakeDesign {
    /**
     * Lists the numbers of pins or pads.
     * @param {number} count Number of them.
     * @param {string} [prefix] Text in front of each number.
     * @returns {string[]}
     */
    static numbers(count, prefix = '') {
        return Array.from({ length: count }, (_, index) => prefix + (index + 1))
    }

    /**
     * Writes the board.
     * @param {FakePart[]} parts Parts of the design.
     * @returns {string}
     */
    static board(parts) {
        return FakePartDocuments.board(
            parts.map(
                (
                    {
                        reference,
                        id,
                        value = '',
                        footprint = 'LAND',
                        pins = ['1', '2'],
                        pads = pins
                    },
                    index
                ) =>
                    FakePartDocuments.footprint({
                        reference,
                        value,
                        name: footprint,
                        x: 45 + 8 * index,
                        more: id ? `(path "/${id}")` : '',
                        pads: pads.map((number, place) => [
                            number,
                            0,
                            place,
                            0,
                            1,
                            0.5
                        ])
                    })
            )
        )
    }

    /**
     * Writes the sheet.
     * @param {FakePart[]} parts Parts of the design.
     * @returns {string}
     */
    static sheet(parts) {
        const symbols = new Map(
            parts.map(({ symbol = 'PART', pins = ['1', '2'] }) => [
                symbol,
                FakePartDocuments.symbol({
                    name: symbol,
                    units: [
                        {
                            pins: pins.map((number, place) => [
                                number,
                                'N' + number,
                                -7.62,
                                -2.54 * place,
                                0,
                                2.54
                            ])
                        }
                    ]
                })
            ])
        )
        return FakePartDocuments.sheet(
            parts.map(
                (
                    {
                        reference,
                        symbol = 'PART',
                        id,
                        value = '',
                        footprint,
                        uses = []
                    },
                    index
                ) => ({
                    reference,
                    symbol,
                    id,
                    value,
                    place: `(at ${25.4 * (index + 1)} 63.5 0)`,
                    more: [
                        footprint &&
                            `(property "Footprint" "Made:${footprint}" (at 0 0 0) ${HIDDEN})`,
                        ...(uses.length
                            ? [
                                  '(instances',
                                  ...uses.map(
                                      ([project, name, path], use) =>
                                          `(project "${project}" (path "${path || '/' + use}" (reference "${name}") (unit 1)))`
                                  ),
                                  ')'
                              ]
                            : [])
                    ]
                        .filter(Boolean)
                        .join(' ')
                })
            ),
            [...symbols.values()]
        )
    }
}
