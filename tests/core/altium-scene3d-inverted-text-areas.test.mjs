import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
    PcbScene3dCopperOutlineTextFactory,
    PcbScene3dDetailCoordinateNormalizer,
    PcbScene3dSilkscreenFactory,
    PcbScene3dViewCompensation,
    PcbScene3dViewScale
} from 'pcb-scene3d-viewer/scene3d'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'
import { FakeEmbeddedFonts } from '../helpers/FakeEmbeddedFonts.mjs'
import { FakeLetterCanvas } from '../helpers/FakeLetterCanvas.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { SvgPictureReader } from '../helpers/SvgPictureReader.mjs'

const MIL_PER_MM = 1 / 0.0254
const BOARD = { width: 2000, height: 1600 }
const LAYERS = {
    top: { copper: 1, silkscreen: 33 },
    bottom: { copper: 32, silkscreen: 34 }
}
const FONT = 'Made Blocks'
// The tall letter before the dash tells directions apart. Exported boards have
// letters of their own, whose dash lies at the same height.
const LETTERS = {
    I: { advance: 250, box: [50, 0, 200, 700] },
    '-': { advance: 500, box: [50, 230, 450, 330] }
}
// The letters of this font have a size of 100 mil in such a text.
const HEIGHT = 115
const MARGIN = 10
const SIZE = { width: 400, height: 200, inset: 20 }
const WHOLE = [0, 0, SIZE.width, SIZE.height]

/**
 * Texts of the top with their place from the lower left corner of the board.
 * The area has its left, lower, right, and upper edge, and a line has the left
 * edge of its visible letters and its baseline, all from the place of the text,
 * to the right and up. This is where Altium Designer puts them.
 */
const TEXTS = [
    // The nine points of an area count by columns, from its upper left corner.
    ...[20, 167.5, 315].flatMap((left, column) =>
        [110, 65, 20].map((foot, row) => ({
            place: [50 + column * 450, 1350 - row * 230],
            frame: { ...SIZE, point: column * 3 + row + 1 },
            area: WHOLE,
            lines: [['I-', left, foot]]
        }))
    ),
    {
        place: [150, 450],
        rotation: 30,
        frame: { ...SIZE, point: 5 },
        area: WHOLE,
        lines: [['I-', 167.5, 65]]
    },
    {
        place: [750, 850],
        rotation: 90,
        isTurnedOver: true,
        frame: { ...SIZE, point: 1 },
        area: WHOLE,
        lines: [['I-', 20, 110]]
    },
    // The baselines are 1.16 times as far apart as the letters are high.
    {
        place: [1250, 830],
        rotation: 200,
        frame: { ...SIZE, point: 8 },
        area: WHOLE,
        lines: [
            ['I-', 315, 105.6],
            ['I', 365, 24.4]
        ]
    },
    // Too narrow for its letters, so it grows to the right.
    {
        place: [1500, 600],
        frame: { width: 40, height: 150, point: 5 },
        area: [0, 0, 65, 150],
        lines: [['I-', 0, 40]]
    },
    // Without a size of its own, an area surrounds what is visible.
    {
        place: [1750, 600],
        rotation: 45,
        area: [-MARGIN, -MARGIN, 65 + MARGIN, 70 + MARGIN],
        lines: [['I-', 0, 0]]
    },
    {
        place: [50, 100],
        material: 'copper',
        frame: { ...SIZE, point: 9 },
        area: WHOLE,
        lines: [['I-', 315, 20]]
    },
    {
        place: [1300, 100],
        material: 'copper',
        rotation: 90,
        frame: { ...SIZE, point: 4 },
        area: WHOLE,
        lines: [['I-', 167.5, 110]]
    }
]

/**
 * Lists the texts of one side. The bottom has those of the top, seen from there.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {object[]}
 */
function textsOf(side) {
    return TEXTS.map((text) => {
        const [x, y] = text.place
        const { rotation = 0, isTurnedOver = false } = text

        return side === 'top'
            ? { ...text, rotation, isMirrored: isTurnedOver }
            : {
                  ...text,
                  place: [BOARD.width - x, y],
                  rotation: (360 - rotation) % 360,
                  isMirrored: !isTurnedOver
              }
    })
}

/**
 * Opens an invented Altium board with inverted texts on both sides, whose font
 * comes with the board.
 * @returns {object} Document model.
 */
function madeBoard() {
    const texts = Object.keys(LAYERS).flatMap((side) =>
        textsOf(side).map(
            ({ material = 'silkscreen', place, lines, ...text }) =>
                FakeNativePcbDrawings.text(
                    {
                        layer: LAYERS[side][material],
                        height: HEIGHT,
                        margin: MARGIN,
                        font: FONT,
                        rotation: text.rotation,
                        isMirrored: text.isMirrored,
                        frame: text.frame
                    },
                    place,
                    lines.map(([letters]) => letters).join('\n')
                )
        )
    )

    return EcadParserService.parseArrayBuffer(
        'made/areas.PcbDoc',
        createNativePcbBuffer(
            [
                {
                    designator: 'U1',
                    footprint: 'BOX',
                    pads: [{ name: '1', x: 1900, y: 100 }]
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: BOARD.width, y: 0 },
                    { x: BOARD.width, y: BOARD.height },
                    { x: 0, y: BOARD.height }
                ],
                layerNames: {
                    [LAYERS.top.copper]: 'Top Layer',
                    [LAYERS.bottom.copper]: 'Bottom Layer',
                    [LAYERS.top.silkscreen]: 'Top Overlay',
                    [LAYERS.bottom.silkscreen]: 'Bottom Overlay'
                },
                records: {
                    Texts6: texts,
                    EmbeddedFonts6: [FakeEmbeddedFonts.record(FONT, LETTERS)]
                }
            }
        )
    )
}

/**
 * Lists places on and around the areas of one side, and which are filled.
 * @param {'top' | 'bottom'} side Board side.
 * @returns {{ name: string, place: [number, number], isFilled: boolean }[]} Places from the lower left corner of the board.
 */
function expectedPlaces(side) {
    return textsOf(side).flatMap((text, index) => {
        const turn = (text.rotation * Math.PI) / 180
        const [left, low, right, high] = text.area
        const [middle, center] = [(left + right) / 2, (low + high) / 2]
        const isInside = ([x, y]) =>
            x > left && x < right && y > low && y < high
        const probe = (name, own, isCut = false) => {
            const [x, y] = own
            const across = text.isMirrored ? -x : x

            return {
                name: `${side} ${index}: ${name}`,
                place: [
                    text.place[0] +
                        across * Math.cos(turn) -
                        y * Math.sin(turn),
                    text.place[1] + across * Math.sin(turn) + y * Math.cos(turn)
                ],
                isFilled: !isCut && isInside(own)
            }
        }

        return [
            probe('lower left corner', [left + 3, low + 3]),
            probe('lower right corner', [right - 3, low + 3]),
            probe('upper right corner', [right - 3, high - 3]),
            probe('upper left corner', [left + 3, high - 3]),
            probe('beside the left edge', [left - 3, center]),
            probe('beside the right edge', [right + 3, center]),
            probe('below the lower edge', [middle, low - 3]),
            probe('above the upper edge', [middle, high + 3]),
            ...text.lines.flatMap(([letters, start, foot]) => [
                probe('middle of I', [start + 4, foot + 35], true),
                probe('upper part of I', [start + 4, foot + 60], true),
                probe('left of I', [start - 3, foot + 35]),
                probe('below I', [start + 4, foot - 3]),
                ...(letters === 'I-'
                    ? [
                          probe(
                              'middle of the dash',
                              [start + 45, foot + 28],
                              true
                          ),
                          probe('above the dash', [start + 60, foot + 60]),
                          probe('below the dash', [start + 60, foot + 10]),
                          probe('behind the dash', [start + 68, foot + 28])
                      ]
                    : [])
            ])
        ]
    })
}

/**
 * Checks all places of the board.
 * @param {(side: 'top' | 'bottom', place: [number, number]) => boolean} isFilled Tells whether a place is filled.
 * @returns {void}
 */
function assertPlaces(isFilled) {
    const wrong = Object.keys(LAYERS)
        .flatMap(expectedPlaces)
        .filter(
            ({ name, place, isFilled: expected }) =>
                isFilled(name.split(' ')[0], place) !== expected
        )
        .map(({ name }) => name)

    assert.deepEqual(wrong, [])
}

test('drawings have the areas of inverted Altium texts where Altium Designer has them', () => {
    const documentModel = madeBoard()
    const drawings = Object.fromEntries(
        Object.keys(LAYERS).map((side) => {
            const markup = EcadRendererService.renderPcb(documentModel, {
                side
            })
            const find = (name) =>
                SvgPictureReader.elements(
                    markup,
                    ({ class: value = '' }, tagName) =>
                        value === name || tagName === name
                )
            const own = (matrix) => {
                const [a, b, c, d, e, f] = matrix
                return new THREE.Matrix3()
                    .set(a, c, e, b, d, f, 0, 0, 1)
                    .invert()
            }
            const areas = find('pcb-text__knockout-fill')
            const letters = [
                ...find('pcb-text__knockout-glyphs'),
                ...find('tspan')
            ].filter(({ text }) => text)
            return [side, { areas, letters, own }]
        })
    )

    assertPlaces((side, [x, y]) => {
        const { areas, letters, own } = drawings[side]
        // The picture shows the bottom from there.
        const point = [side === 'top' ? x : BOARD.width - x, BOARD.height - y]
        const holds = (matrix, [left, top, right, bottom]) => {
            const spot = new THREE.Vector2(...point).applyMatrix3(own(matrix))
            return (
                spot.x > left &&
                spot.x < right &&
                spot.y > top &&
                spot.y < bottom
            )
        }
        const value = ({ attributes }, name) => Number(attributes[name])

        return (
            areas.some((area) => {
                const [left, top] = [value(area, 'x'), value(area, 'y')]
                return holds(area.matrix, [
                    left,
                    top,
                    left + value(area, 'width'),
                    top + value(area, 'height')
                ])
            }) &&
            !letters.some((line) =>
                FakeLetterCanvas.boxes(LETTERS, line.text, 100).some((edges) =>
                    holds(
                        line.matrix,
                        edges.map(
                            (edge, index) =>
                                edge + value(line, index % 2 ? 'y' : 'x')
                        )
                    )
                )
            )
        )
    })
})

test('the 3D view has the areas of inverted Altium texts where Altium Designer has them', (t) => {
    FakeLetterCanvas.install(t, LETTERS)
    const scene = EcadScene3dService.build(madeBoard())
    const scale = PcbScene3dViewScale.resolve('isometric', scene)
    const view = new THREE.Group()
    view.scale.copy(scale)
    view.add(
        PcbScene3dSilkscreenFactory.buildGroup(
            THREE,
            scene.detail.silkscreen,
            31,
            -31,
            PcbScene3dDetailCoordinateNormalizer.create(scene)
        ),
        PcbScene3dCopperOutlineTextFactory.buildGroup(THREE, scene)
    )
    PcbScene3dViewCompensation.apply(view, scale)
    view.updateMatrixWorld(true)

    assertPlaces((side, [x, y]) => {
        const height = side === 'top' ? 1 : -1
        const seen = new THREE.Raycaster(
            new THREE.Vector3(
                x - BOARD.width / 2,
                y - BOARD.height / 2,
                height * 100
            ),
            new THREE.Vector3(0, 0, -height),
            0,
            100
        ).intersectObject(view)

        return seen.some(({ object, uv }) => {
            const { image } = object.material.alphaMap
            return image.isPainted(
                uv.x * image.width,
                (1 - uv.y) * image.height
            )
        })
    })
})

for (const [format, read] of Object.entries(ASSEMBLY_READERS)) {
    test(`exported ${format} files have the areas of inverted Altium texts where Altium Designer has them`, async () => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({
            format,
            documentModel: madeBoard(),
            includeModels: false,
            renderFallbackBodies: false
        })
        const triangles = await read(new Uint8Array(bytes))
        // The faces of the board lie 0.8 mm from its middle.
        const faces = Object.fromEntries(
            [
                ['top', 1],
                ['bottom', -1]
            ].map(([side, sign]) => [
                side,
                triangles
                    .filter((corners) =>
                        corners.every(([, height]) => height * sign > 0.81)
                    )
                    .map((corners) =>
                        corners.map(([x, , y]) => [
                            BOARD.width / 2 + x * MIL_PER_MM,
                            BOARD.height / 2 - y * MIL_PER_MM
                        ])
                    )
            ])
        )

        assertPlaces((side, place) =>
            faces[side].some((corners) => covers(corners, place))
        )
    })
}
