import { EcadGerberFabrication } from '../../src/core/ecad/EcadGerberFabrication.mjs'

/**
 * Invented Gerber and drill files of one board, as they come in a ZIP. The
 * board measures 40 by 30 mm. Its cut corner lies on the right seen from the
 * top, so that a mirrored view stands out.
 */
export class FakeGerberPackage {
    /** Contents by path. */
    static FILES = {
        'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
            ...FakeGerberPackage.#area([14, 12], [26, 12], [26, 18], [14, 18]),
            ...FakeGerberPackage.#line('C,0.5', [5, 5], [20, 5], [30, 9]),
            ...FakeGerberPackage.#pads('R,2X1.4', [5, 5], [30, 9]),
            ...FakeGerberPackage.#pads('C,1.6', [10, 22], [8, 26])
        ]),
        'made/board-B_Cu.gbl': FakeGerberPackage.#layer([
            ...FakeGerberPackage.#line(
                'C,0.5',
                [10, 22],
                [18, 22],
                [18, 26],
                [8, 26]
            ),
            ...FakeGerberPackage.#pads('C,1.6', [10, 22], [8, 26]),
            ...FakeGerberPackage.#pads('O,2.4X1.2', [33, 14], [33, 18])
        ]),
        'made/board-F_Mask.gts': FakeGerberPackage.#layer([
            ...FakeGerberPackage.#pads('R,2.2X1.6', [5, 5], [30, 9]),
            ...FakeGerberPackage.#pads('C,1.8', [10, 22])
        ]),
        'made/board-B_Mask.gbs': FakeGerberPackage.#layer([
            ...FakeGerberPackage.#pads('C,1.8', [10, 22]),
            ...FakeGerberPackage.#pads('O,2.6X1.4', [33, 14], [33, 18])
        ]),
        'made/board-F_Paste.gtp': FakeGerberPackage.#layer(
            FakeGerberPackage.#pads('R,1.8X1.2', [5, 5], [30, 9])
        ),
        'made/board-B_Paste.gbp': FakeGerberPackage.#layer(
            FakeGerberPackage.#pads('O,2.2X1', [33, 14], [33, 18])
        ),
        'made/board-F_SilkS.gto': FakeGerberPackage.#layer([
            ...FakeGerberPackage.#line('C,0.2', [4, 9], [4, 13], [7, 13]),
            ...FakeGerberPackage.#line('C,0.2', [4, 11], [6, 11])
        ]),
        'made/board-B_SilkS.gbo': FakeGerberPackage.#layer(
            FakeGerberPackage.#line('C,0.2', [28, 24], [28, 20], [25, 20])
        ),
        'made/board-Edge_Cuts.gm1': FakeGerberPackage.#layer(
            FakeGerberPackage.#line(
                'C,0.1',
                [0, 0],
                [40, 0],
                [40, 22],
                [32, 30],
                [0, 30],
                [0, 0]
            )
        ),
        'made/board-PTH.drl': FakeGerberPackage.#holes(0.8, [10, 22], [8, 26]),
        'made/board-NPTH.drl': FakeGerberPackage.#holes(3.2, [36, 4], [4, 16])
    }

    /** What the artwork files are for, in the order of `FILES`. */
    static #FUNCTIONS = [
        'Copper,L1,Top',
        'Copper,L2,Bot',
        'Soldermask,Top',
        'Soldermask,Bot',
        'Paste,Top',
        'Paste,Bot',
        'Legend,Top',
        'Legend,Bot',
        'Profile,NP'
    ]

    /**
     * Returns the same files with artwork that is only numbered. Its files
     * state their function themselves, as programs for circuit boards do.
     * @returns {{ [path: string]: string }}
     */
    static numbered() {
        const files = Object.entries(FakeGerberPackage.FILES)
        return Object.fromEntries(
            files.map(([path, content], index) => {
                const purpose = FakeGerberPackage.#FUNCTIONS[index]
                return purpose
                    ? [
                          `made/board-${index + 1}.gbr`,
                          content.replace(
                              '%MOMM*%',
                              `%MOMM*%\n%TF.FileFunction,${purpose}*%`
                          )
                      ]
                    : [path, content]
            })
        )
    }

    /**
     * Returns the id that the parser gave to a file of an opened package.
     * @param {object} documentModel Opened package.
     * @param {string} name Part of the file name that tells the layer, such as `F_Cu`.
     * @returns {string}
     */
    static layerId(documentModel, name) {
        return EcadGerberFabrication.layers(documentModel).find(
            ({ fileName }) => fileName.includes(`board-${name}.`)
        ).id
    }

    /**
     * Writes a layer file.
     * @param {string[]} commands Drawing commands.
     * @returns {string}
     */
    static #layer(commands) {
        const apertures = [...new Set(commands.filter((row) => row[0] === '%'))]
        const numbers = new Map(
            apertures.map((aperture, index) => [aperture, 10 + index])
        )

        return [
            '%FSLAX34Y34*%',
            '%MOMM*%',
            ...apertures.map(
                (aperture) => `%ADD${numbers.get(aperture)}${aperture.slice(1)}`
            ),
            'G01*',
            ...commands.map((row) =>
                numbers.has(row) ? `D${numbers.get(row)}*` : row
            ),
            'M02*',
            ''
        ].join('\n')
    }

    /**
     * Draws a line through points.
     * @param {string} aperture Aperture.
     * @param {number[][]} points Points in millimeters.
     * @returns {string[]}
     */
    static #line(aperture, ...points) {
        return [`%${aperture}*%`, ...FakeGerberPackage.#path(points)]
    }

    /**
     * Places the same pad at several points.
     * @param {string} aperture Aperture.
     * @param {number[][]} points Points in millimeters.
     * @returns {string[]}
     */
    static #pads(aperture, ...points) {
        return [
            `%${aperture}*%`,
            ...points.map((point) => FakeGerberPackage.#point(point, 3))
        ]
    }

    /**
     * Fills the area between points.
     * @param {number[][]} points Corners in millimeters.
     * @returns {string[]}
     */
    static #area(...points) {
        return [
            'G36*',
            ...FakeGerberPackage.#path([...points, points[0]]),
            'G37*'
        ]
    }

    /**
     * Moves to the first point and draws to all others.
     * @param {number[][]} points Points in millimeters.
     * @returns {string[]}
     */
    static #path(points) {
        return points.map((point, index) =>
            FakeGerberPackage.#point(point, index ? 1 : 2)
        )
    }

    /**
     * Writes one point with its operation.
     * @param {number[]} point Point in millimeters.
     * @param {1 | 2 | 3} operation Draw, move, or flash.
     * @returns {string}
     */
    static #point([x, y], operation) {
        return `X${x * 10000}Y${y * 10000}D0${operation}*`
    }

    /**
     * Writes a drill file with one tool.
     * @param {number} diameter Diameter in millimeters.
     * @param {number[][]} points Points in millimeters.
     * @returns {string}
     */
    static #holes(diameter, ...points) {
        return [
            'M48',
            'METRIC',
            `T1C${diameter.toFixed(3)}`,
            '%',
            'G90',
            'T1',
            ...points.map(([x, y]) => `X${x.toFixed(1)}Y${y.toFixed(1)}`),
            'M30',
            ''
        ].join('\n')
    }
}
