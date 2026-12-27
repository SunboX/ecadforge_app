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
                          FakeGerberPackage.#stating(purpose, content)
                      ]
                    : [path, content]
            })
        )
    }

    /**
     * Returns the files of a round board with bends, a ring, and a slot. It
     * measures 30 mm, and its middle lies at 20, 15.
     * @param {'Excellon' | 'Gerber'} [drillFormat] Format of the drill files.
     * @returns {{ [path: string]: string }}
     */
    static round(drillFormat = 'Excellon') {
        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
                ...FakeGerberPackage.#arc('C,0.5', [30, 15], [10, 15]),
                ...FakeGerberPackage.#pads('C,1.6', [10, 15], [30, 15])
            ]),
            'made/board-F_SilkS.gto': FakeGerberPackage.#layer([
                ...FakeGerberPackage.#arc('C,0.2', [24, 15], [24, 15]),
                ...FakeGerberPackage.#arc('C,0.2', [26, 15], [14, 15]),
                ...FakeGerberPackage.#line('C,0.2', [14, 13], [26, 13]),
                ...FakeGerberPackage.#area([19, 18], [21, 18], [20, 20]),
                ...FakeGerberPackage.#pads('C,0.6', [20, 21])
            ]),
            'made/board-Edge_Cuts.gm1': FakeGerberPackage.#layer(
                FakeGerberPackage.#arc('C,0.1', [35, 15], [35, 15])
            ),
            ...(drillFormat === 'Gerber'
                ? {
                      'made/board-PTH-drl.gbr': FakeGerberPackage.#stating(
                          'Plated,1,2,PTH,Drill',
                          FakeGerberPackage.#layer([
                              ...FakeGerberPackage.#pads(
                                  'C,0.8',
                                  [10, 15],
                                  [30, 15]
                              ),
                              ...FakeGerberPackage.#line(
                                  'C,0.8',
                                  [18, 7],
                                  [22, 7]
                              )
                          ])
                      ),
                      'made/board-NPTH-drl.gbr': FakeGerberPackage.#stating(
                          'NonPlated,1,2,NPTH,Drill',
                          FakeGerberPackage.#layer(
                              FakeGerberPackage.#pads('C,3.2', [20, 26])
                          )
                      )
                  }
                : {
                      'made/board-PTH.drl': FakeGerberPackage.#holes(
                          0.8,
                          [10, 15],
                          [30, 15],
                          [18, 7, 22, 7]
                      ),
                      'made/board-NPTH.drl': FakeGerberPackage.#holes(
                          3.2,
                          [20, 26]
                      )
                  })
        }
    }

    /**
     * Returns the files of a board with vias below the solder mask, the same on
     * both sides: in a plane, on its edge, and with teardrops that overlap each
     * other. A bend with free ends lies beside them.
     * @returns {{ [path: string]: string }}
     */
    static tented() {
        const area = FakeGerberPackage.#area
        const vias = [
            [6, 6],
            [10, 24],
            [16, 14],
            [34, 24],
            [34, 6]
        ]
        const copper = FakeGerberPackage.#layer([
            ...area([2, 2], [16, 2], [16, 28], [2, 28]),
            ...FakeGerberPackage.#pads('C,1.2', ...vias),
            ...area([34, 5.4], [34, 6.6], [37, 6]),
            ...area([34.6, 6], [33.4, 6], [34, 9]),
            ...FakeGerberPackage.#arc('C,1', [30, 15], [20, 25])
        ])
        // Only the holes of the board edge are free of the solder mask.
        const mask = FakeGerberPackage.#layer(
            FakeGerberPackage.#pads('C,3.4', [36, 15])
        )

        return {
            'made/board-F_Cu.gtl': copper,
            'made/board-B_Cu.gbl': copper,
            'made/board-F_Mask.gts': mask,
            'made/board-B_Mask.gbs': mask,
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1'],
            'made/board-PTH.drl': FakeGerberPackage.#holes(0.6, ...vias),
            'made/board-NPTH.drl': FakeGerberPackage.#holes(3.2, [36, 15])
        }
    }

    /**
     * Returns the files of a board with a pad of own shape beside a round one,
     * on both sides and on the silkscreen. An outline, a circle, and a line
     * form the pad, and a second circle clears its middle.
     * @returns {{ [path: string]: string }}
     */
    static shaped() {
        const pads = FakeGerberPackage.#headed(
            FakeGerberPackage.#layer([
                ...FakeGerberPackage.#pads('OWN', [10, 10]),
                ...FakeGerberPackage.#pads('C,1.6', [20, 10])
            ]),
            '%AMOWN*',
            '4,1,3,-2,-1,2,-1,0,2,-2,-1,0*',
            '1,1,1,3,0,0*',
            '20,1,0.4,-2,-2,2,-2,0*',
            '1,0,0.8,0,0,0*%'
        )
        return {
            'made/board-F_Cu.gtl': pads,
            'made/board-B_Cu.gbl': pads,
            'made/board-F_SilkS.gto': pads,
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1']
        }
    }

    /**
     * Returns the files of a board that shows every kind of object on both
     * sides: a track, an area, pads, a small via, and the silkscreen. One more
     * file is for the fabrication.
     * @returns {{ [path: string]: string }}
     */
    static varied() {
        const { FILES } = FakeGerberPackage
        const via = FakeGerberPackage.#pads('C,0.8', [24, 24])
        const copper = (y) =>
            FakeGerberPackage.#layer([
                ...FakeGerberPackage.#line('C,0.5', [5, y], [15, y]),
                ...FakeGerberPackage.#area(
                    [20, y - 1],
                    [24, y - 1],
                    [24, y + 1],
                    [20, y + 1]
                ),
                ...FakeGerberPackage.#pads('R,2X1.4', [28, y], [32, y]),
                ...via
            ])
        const openings = (y) =>
            FakeGerberPackage.#layer(
                FakeGerberPackage.#pads('R,2.2X1.6', [28, y])
            )

        return {
            ...FILES,
            'made/board-F_Cu.gtl': copper(5),
            'made/board-B_Cu.gbl': copper(10),
            'made/board-F_Mask.gts': openings(5),
            'made/board-B_Mask.gbs': openings(10),
            'made/board-F_Fab.gbr': FakeGerberPackage.#stating(
                'AssemblyDrawing,Top',
                FakeGerberPackage.#layer(
                    FakeGerberPackage.#line('C,0.1', [5, 7], [15, 7])
                )
            ),
            'made/board-PTH.drl': FakeGerberPackage.#holes(0.4, [24, 24])
        }
    }

    /**
     * Returns the files of a board that clears shapes of every kind out of an
     * area, a pad, a track, and the silkscreen. A pad that comes later fills
     * one of the gaps again. All copper of the top is bare. The silkscreen has
     * a round, a square, and an oval dot, and a white field with a cut-out
     * line over a covered track.
     * @returns {{ [path: string]: string }}
     */
    static cleared() {
        const { FILES } = FakeGerberPackage
        const pads = FakeGerberPackage.#pads
        const line = FakeGerberPackage.#line
        const area = FakeGerberPackage.#area
        const box = ([left, bottom], [right, top]) =>
            area([left, bottom], [right, bottom], [right, top], [left, top])

        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
                ...box([2, 2], [18, 14]),
                ...pads('C,4', [24, 5]),
                ...line('C,1', [22, 12], [38, 12]),
                ...line('C,1', [22, 24], [38, 24]),
                '%LPC*%',
                ...pads('C,3', [5, 11], [10, 11]),
                ...pads('C,1.5', [24, 5]),
                ...line('C,1', [3, 6], [17, 6]),
                ...box([13, 9.5], [16, 12.5]),
                ...pads('R,1X3', [30, 12]),
                '%LPD*%',
                ...pads('C,1.5', [10, 11])
            ]),
            'made/board-F_Mask.gts': FakeGerberPackage.#layer(
                box([1, 1], [39, 15])
            ),
            'made/board-F_SilkS.gto': FakeGerberPackage.#layer([
                ...pads('C,1', [4, 18]),
                ...pads('R,1X1', [8, 18]),
                ...pads('O,2X1', [12, 18]),
                ...line('C,0.3', [3, 28], [17, 28]),
                ...box([24, 21], [36, 27]),
                '%LPC*%',
                ...pads('R,1X1', [10, 28]),
                ...line('C,1', [26, 24], [34, 24])
            ]),
            'made/board-Edge_Cuts.gm1': FILES['made/board-Edge_Cuts.gm1']
        }
    }

    /**
     * Returns the files of a board whose silkscreen has areas with bare pads on
     * their edges: one that also crosses a gap of the area, one across two
     * sides that leaves the corner free, and one that cuts a narrow area in two.
     * @returns {{ [path: string]: string }}
     */
    static edged() {
        const { FILES } = FakeGerberPackage
        const pads = FakeGerberPackage.#pads
        const area = FakeGerberPackage.#area
        const box = ([left, bottom], [right, top]) =>
            area([left, bottom], [right, bottom], [right, top], [left, top])
        const bare = FakeGerberPackage.#layer(
            pads('C,2.4', [3, 8], [18, 4], [10, 20])
        )

        return {
            'made/board-F_Cu.gtl': bare,
            'made/board-F_Mask.gts': bare,
            'made/board-F_SilkS.gto': FakeGerberPackage.#layer([
                ...box([2, 3], [13, 13]),
                ...box([17, 3], [28, 13]),
                ...box([4, 19], [16, 21]),
                '%LPC*%',
                ...pads('C,4', [6, 8])
            ]),
            'made/board-Edge_Cuts.gm1': FILES['made/board-Edge_Cuts.gm1']
        }
    }

    /**
     * Returns the files of a board whose pads are drawn with a round pen
     * instead of being flashed, on both sides: straight and slanted ones with a
     * round hole or a slot, one with its hole at an end, one with two holes,
     * and a bend. On the top, a track ends in a flashed pad.
     * @returns {{ [path: string]: string }}
     */
    static drawn() {
        const line = FakeGerberPackage.#line
        const drawn = [
            ...line('C,2', [4.5, 25], [7.5, 25]),
            ...line('C,2', [12.5, 25], [15.5, 25]),
            ...line('C,2', [20.5, 25], [23.5, 25]),
            ...line('C,2', [4, 16], [7, 19]),
            ...line('C,2', [11, 16], [14, 19]),
            ...line('C,2', [5, 10], [13, 10]),
            ...FakeGerberPackage.#arc('C,2', [25, 15], [20, 20])
        ]

        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
                ...drawn,
                ...FakeGerberPackage.#pads('C,2', [30, 20]),
                ...line('C,0.5', [30, 20], [36, 20])
            ]),
            'made/board-B_Cu.gbl': FakeGerberPackage.#layer(drawn),
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1'],
            'made/board-PTH.drl': FakeGerberPackage.#holes(
                1,
                [6, 25],
                [13, 25, 15, 25],
                [20.5, 25],
                [5.5, 17.5],
                [11.5, 16.5, 13.5, 18.5],
                [6, 10],
                [12, 10],
                [23, 19],
                [30, 20]
            )
        }
    }

    /**
     * Returns the files of a board with round corners, a square cutout, and a
     * slot with round ends, or with a window that takes most of the board. All
     * strokes of the edges stand in no order, and some run against the others.
     * @param {boolean} [isFrame] Whether the board has the window.
     * @returns {{ [path: string]: string }}
     */
    static loose(isFrame = false) {
        // Start and end of each stroke, and the middle of those that are bends.
        const edge = [
            [40, 25, 35, 30, 35, 25],
            [5, 0, 35, 0],
            [0, 5, 5, 0, 5, 5],
            [0, 5, 0, 25],
            [35, 0, 40, 5, 35, 5],
            [35, 30, 5, 30],
            [5, 30, 0, 25, 5, 25],
            [40, 25, 40, 5]
        ]
        const cutouts = [
            [14, 14, 8, 14],
            [30, 20, 22, 20],
            [8, 8, 14, 8],
            [30, 16, 30, 20, 30, 18],
            [14, 14, 14, 8],
            [22, 20, 22, 16, 22, 18],
            [8, 8, 8, 14],
            [22, 16, 30, 16]
        ]
        const window = [
            [36, 26, 36, 4],
            [4, 4, 36, 4],
            [4, 26, 4, 4],
            [4, 26, 36, 26]
        ]
        const inner = isFrame ? window : cutouts

        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer(
                FakeGerberPackage.#pads('R,1X1', [20, 2], [38, 15])
            ),
            'made/board-Edge_Cuts.gm1': FakeGerberPackage.#stating(
                'Profile,NP',
                FakeGerberPackage.#layer([
                    '%C,0.1*%',
                    ...edge.flatMap((stroke, index) =>
                        [stroke, inner[index]]
                            .filter(Boolean)
                            .flatMap(FakeGerberPackage.#stroke)
                    )
                ])
            )
        }
    }

    /**
     * Returns the files of a board with an area of copper on both sides. Some
     * of its holes lie in the area, and a track on the top ends at another one.
     * @param {{ size: number[], area: number[][], hole: number, vias: number[][], pads: number[][], copper: { via: number, pad: number }, track: number[][] }} board Places, widths of the holes and of the copper around them, corners of the area, and ends of the track, all in millimeters.
     * @returns {{ [path: string]: string }}
     */
    static poured({ size, area, hole, vias, pads, copper, track }) {
        const [width, height] = size
        const [[left, low], [right, high]] = area
        const both = [
            ...FakeGerberPackage.#area(
                [left, low],
                [right, low],
                [right, high],
                [left, high]
            ),
            ...FakeGerberPackage.#pads('C,' + copper.via, ...vias),
            ...FakeGerberPackage.#pads('C,' + copper.pad, ...pads)
        ]

        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
                ...both,
                ...FakeGerberPackage.#line('C,0.5', ...track)
            ]),
            'made/board-B_Cu.gbl': FakeGerberPackage.#layer(both),
            'made/board-Edge_Cuts.gm1': FakeGerberPackage.#layer(
                FakeGerberPackage.#line(
                    'C,0.1',
                    [0, 0],
                    [width, 0],
                    [width, height],
                    [0, height],
                    [0, 0]
                )
            ),
            'made/board-PTH.drl': FakeGerberPackage.#holes(
                hole,
                ...vias,
                ...pads
            )
        }
    }

    /**
     * Returns the files of a board with open and covered copper, in the way
     * that KiCad writes them. Pads with round corners are macros, in the copper
     * and in the mask, and one drill file holds plated and other holes. It also
     * mills a half circle.
     * @returns {{ [path: string]: string }}
     */
    static masked() {
        const layer = (...commands) =>
            FakeGerberPackage.#headed(
                FakeGerberPackage.#layer(commands.flat()),
                // Width, height, and radius of the corners.
                '%AMROUND*',
                '21,1,$1,$2-2X$3,0,0,0*',
                '21,1,$1-2X$3,$2,0,0,0*',
                ...[
                    ['', ''],
                    ['-', ''],
                    ['', '-'],
                    ['-', '-']
                ].map(
                    ([left, down], index) =>
                        `1,1,2X$3,${left}$1/2${left ? '+' : '-'}$3,${down}$2/2${down ? '+' : '-'}$3*${index === 3 ? '%' : ''}`
                )
            )
        const pads = FakeGerberPackage.#pads

        return {
            'made/board-F_Cu.gtl': layer(
                pads('ROUND,2X1.4X0.3', [6, 6], [6, 12]),
                pads('C,2', [14, 6]),
                pads('C,1', [14, 12], [22, 12])
            ),
            'made/board-B_Cu.gbl': layer(
                pads('C,2', [14, 6]),
                pads('C,1', [14, 12], [22, 12])
            ),
            'made/board-F_Mask.gts': layer(
                pads('ROUND,2.2X1.6X0.4', [6, 6]),
                pads('ROUND,2.2X2.2X0.5', [14, 6]),
                pads('C,0.8', [22, 12])
            ),
            'made/board-B_Mask.gbs': layer(pads('ROUND,2.2X2.2X0.5', [14, 6])),
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1'],
            'made/board.drl': [
                'M48',
                'METRIC',
                '; #@! TA.AperFunction,Plated,PTH,ViaDrill',
                'T1C0.400',
                '; #@! TA.AperFunction,Plated,PTH,ComponentDrill',
                'T2C1.000',
                '; #@! TA.AperFunction,NonPlated,NPTH,ComponentDrill',
                'T3C1.500',
                '%',
                'G90',
                'G05',
                'T1',
                'X14.0Y12.0',
                'X22.0Y12.0',
                'T2',
                'X14.0Y6.0',
                'T3',
                'X34.0Y5.0',
                'G00X20.0Y22.0',
                'M15',
                'G03X28.0Y22.0A4.0',
                'M16',
                'G05',
                'M30',
                ''
            ].join('\n')
        }
    }

    /**
     * Returns the files of a board whose drill files state holes in short: as a
     * row, behind a moved zero point, relative to the last one, by one axis, as
     * a milled circle, and as a repeated pattern. The machine also pauses and
     * parks, which drills nothing.
     * @param {boolean} [isShort] False to state every hole in full instead.
     * @returns {{ [path: string]: string }}
     */
    static drilled(isShort = true) {
        const drills = (tools, commands) =>
            ['M48', 'METRIC', ...tools, '%', 'G90', ...commands, 'M30', '']
                .flat()
                .join('\n')
        const row = [6, 8, 10, 12, 14, 16].map((x) => [x, 26])
        const vias = [
            [6, 20],
            [8, 20],
            [8, 18]
        ]
        const pattern = [6, 8, 11, 13, 16, 18].map((x) => [x, 6])
        const full = (points) =>
            points.map(([x, y]) => `X${x.toFixed(1)}Y${y.toFixed(1)}`)
        const pads = FakeGerberPackage.#layer([
            ...FakeGerberPackage.#pads('C,1.8', ...row),
            ...FakeGerberPackage.#pads('O,5X2', [23.5, 13]),
            ...FakeGerberPackage.#pads('C,1.2', ...vias, ...pattern)
        ])

        return {
            'made/board-F_Cu.gtl': pads,
            'made/board-B_Cu.gbl': pads,
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1'],
            'made/board-PTH.drl': drills(
                ['T1C1.000', 'T2C0.600'],
                isShort
                    ? [
                          ['T1F200S65', 'G04X5.0', 'X6.0Y26.0', 'R5X2.0'],
                          ['G93X20.0Y10.0', 'X2.0Y3.0G85X5.0', 'G93X0Y0'],
                          ['T2', 'X6.0Y20.0', 'G91', 'X2.0', 'Y-2.0', 'G90'],
                          ['M00X39.0Y29.0', 'M25', 'X6.0Y6.0', 'X8.0'],
                          ['M01', 'R2M02X5.0Y0', 'M08']
                      ]
                    : [
                          ['T1', ...full(row), 'X22.0Y13.0G85X25.0Y13.0'],
                          ['T2', ...full([...vias, ...pattern])]
                      ]
            ),
            'made/board-NPTH.drl': isShort
                ? drills(['T1C1.000'], ['T1', 'G32X34.0Y6.0A1.6'])
                : drills(['T1C3.200'], ['T1', 'X34.0Y6.0'])
        }
    }

    /**
     * Returns the files of a panel. Both of its boards are flashes of one block
     * with a track and a pad.
     * @returns {{ [path: string]: string }}
     */
    static panel() {
        return {
            'made/board-F_Cu.gtl': FakeGerberPackage.#layer([
                'BEGIN',
                ...FakeGerberPackage.#line('C,0.5', [2, 5], [12, 5]),
                ...FakeGerberPackage.#pads('C,1.6', [12, 5]),
                'END',
                'D50*',
                FakeGerberPackage.#point([0, 0], 3),
                FakeGerberPackage.#point([20, 0], 3)
            ])
                .replace('BEGIN', '%ABD50*%')
                .replace('END', '%AB*%'),
            'made/board-Edge_Cuts.gm1':
                FakeGerberPackage.FILES['made/board-Edge_Cuts.gm1']
        }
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
     * Lets a file state what it is for.
     * @param {string} purpose X2 file function.
     * @param {string} content Layer file.
     * @returns {string}
     */
    static #stating(purpose, content) {
        return FakeGerberPackage.#headed(
            content,
            `%TF.FileFunction,${purpose}*%`
        )
    }

    /**
     * Adds rows to the head of a layer file.
     * @param {string} content Layer file.
     * @param {string[]} rows Commands.
     * @returns {string}
     */
    static #headed(content, ...rows) {
        return content.replace('%MOMM*%', ['%MOMM*%', ...rows].join('\n'))
    }

    /**
     * Writes a layer file.
     * @param {string[]} commands Drawing commands.
     * @returns {string}
     */
    static #layer(commands) {
        // Rows with a percent sign name apertures, except for the polarity.
        const apertures = [
            ...new Set(commands.filter((row) => /^%(?!LP[CD]\*)/.test(row)))
        ]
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
     * Draws a bend against the clock around the middle of the round board. It
     * is a whole ring when it ends where it starts.
     * @param {string} aperture Aperture.
     * @param {number[]} from Start in millimeters.
     * @param {number[]} to End in millimeters.
     * @returns {string[]}
     */
    static #arc(aperture, from, to) {
        return [
            `%${aperture}*%`,
            ...FakeGerberPackage.#stroke([...from, ...to, 20, 15])
        ]
    }

    /**
     * Draws one stroke with the aperture in use.
     * @param {number[]} stroke Start and end, and the middle of a bend against the clock, in millimeters.
     * @returns {string[]}
     */
    static #stroke([startX, startY, endX, endY, middleX, middleY]) {
        const start = FakeGerberPackage.#point([startX, startY], 2)
        const end = FakeGerberPackage.#point([endX, endY], 1)
        if (middleX === undefined) return [start, end]

        const [i, j] = [middleX - startX, middleY - startY]
        return [
            start,
            'G75*',
            'G03' + end.replace('D', `I${i * 10000}J${j * 10000}D`),
            'G01*'
        ]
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
     * @param {number[][]} points Points in millimeters. Two in a row are the ends of a slot.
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
            ...points.map(([x, y, ...end]) =>
                [[x, y], end]
                    .filter((point) => point.length)
                    .map(([x, y]) => `X${x.toFixed(1)}Y${y.toFixed(1)}`)
                    .join('G85')
            ),
            'M30',
            ''
        ].join('\n')
    }
}
