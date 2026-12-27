import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbObjectVisibilityModel } from '../../src/core/PcbObjectVisibilityModel.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeObjectRows } from '../helpers/FakeObjectRows.mjs'
import { FakeSliderBoards } from '../helpers/FakeSliderBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = await readFile(
    new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
    'utf8'
)
const OTHER_SIDE = { top: 'bottom', bottom: 'top' }
const SLIDERS = PcbObjectVisibilityModel.resolveObjectCategories().map(
    ({ key }) => key
)

/**
 * The objects that each slider reaches, by their names in the drawing: part,
 * kind, and layer. All other sliders reach none. R1 and J1 lie on the top, and
 * R2 lies on the bottom. A drawing of an Altium board does not name the parts
 * of the far side, but on its copper only parts have arcs and pads. Its holes
 * lie in the group of their pad or via. An area that KiCad fills beside the
 * copper follows the slider of its layer and that of the areas. Shapes that are
 * drawn on copper go with the areas if they are filled, and with the tracks
 * otherwise. The rows of the CircuitJSON board are called by their kind, and
 * the files of the Gerber package show each kind of copper in a form of its own.
 */
const REACHED = {
    KiCad: () => ({
        'components-top': /^(R1|J1) /,
        'components-bottom': /^R2 /,
        tracks: /^(track|arc) |line .\.Cu$/,
        vias: /^via /,
        pads: / pad( |$)/,
        holes: /-hole/,
        zones: /^zone |path .\.Cu$/,
        keepouts: /^keepout/,
        'footprint-text': /text /,
        'solder-mask': / .\.Mask$/,
        silkscreen: / .\.SilkS$|^target/,
        page: /^board/
    }),
    Altium: (side) => ({
        'components-top': side === 'top' ? /^(R1 |J1 |pad-hole)/ : /^(arc|pad)/,
        'components-bottom': side === 'top' ? /^(arc|pad) / : /^R2 /,
        tracks: /(track|arc) L(1|32)$/,
        vias: /^via/,
        pads: /pad/,
        holes: /-hole/,
        zones: /^fill /,
        keepouts: /^keepout /,
        'footprint-text': /text /,
        'solder-mask': / L3[78]$/,
        'solder-paste': / L3[56]$/,
        silkscreen: / L3[34]$/,
        fabrication: / L57$/,
        page: /^board/
    }),
    CircuitJSON: () => ({
        'components-top': /^R1 /,
        'components-bottom': /^R2 /,
        tracks: /track$/,
        vias: /via( ring)?$/,
        // The hole of a drilled pad goes with the pad.
        pads: /pad( hole)?$/,
        holes: /hole$/,
        zones: /zone( edge)?$/,
        keepouts: /keepout$/,
        'footprint-text': /text$/,
        'rats-nest': /^ratsnest/,
        'solder-mask': /mask/,
        'solder-paste': /paste/,
        silkscreen: /silkscreen/,
        fabrication: /fabrication/,
        courtyards: /courtyard/,
        groups: /^group/,
        'anchor-offsets': /^anchor-offset/,
        page: /^board/
    }),
    Gerber: () => ({
        tracks: /copper line$/,
        vias: /copper circle$/,
        pads: /copper rect$/,
        holes: /drill/,
        zones: /copper polygon$/,
        silkscreen: /silkscreen/,
        page: /^board/
    }),
    // Files that the drawing of the whole board leaves out.
    'Gerber files': () => ({
        'solder-mask': /mask/,
        'solder-paste': /paste/,
        fabrication: /^fabrication/
    })
}

/**
 * What a measured area lists around some places on the top of a board, in
 * millimeters: the name in front of a row, and the objects behind it. The
 * sidebar has one row for all drawings that belong to no part.
 */
const LISTED = {
    KiCad: [
        [
            [106, 90],
            ['Pad', 'R1 pad F.Cu']
        ],
        [
            [108, 92],
            ['Track', 'R1 line F.Cu'],
            ['Silkscreen', 'R1 line F.SilkS'],
            ['Note', 'R1 line F.Mask']
        ],
        [
            [108, 86],
            ['Silkscreen', 'R1 text F.SilkS'],
            ['Text', 'R1 text F.SilkS']
        ],
        [
            [108, 94],
            ['Text', 'R1 text F.Cu']
        ],
        [
            [126, 102],
            ['Track', 'line F.Cu'],
            ['Note', 'line F.SilkS', 'line F.Mask']
        ],
        [
            [126, 97],
            ['Text', 'text F.Cu'],
            ['Text', 'text F.SilkS'],
            ['Note', 'text F.Mask']
        ],
        [
            [140, 86],
            ['Track', 'track F.Cu']
        ],
        [
            [140, 102],
            ['Zone', 'zone F.Cu']
        ],
        [
            [140, 108],
            ['Note', 'zone F.SilkS']
        ],
        [
            [140, 112],
            ['Note', 'zone F.Mask']
        ],
        [
            [146, 90],
            ['Via', 'via F.Cu']
        ],
        [
            [148, 102],
            ['Keepout', 'keepout F.Cu']
        ],
        [
            [148, 109],
            ['Zone', 'path F.Cu']
        ],
        [
            [152, 90],
            ['Pad', 'J1 pad']
        ]
    ],
    Altium: [
        [
            [5.08, 10.16],
            ['Pad', 'R1 pad L1']
        ],
        [
            [8.407, 7.62],
            ['Track', 'R1 arc L1']
        ],
        [
            [8.128, 12.446],
            ['Silkscreen', 'R1 region L33']
        ],
        [
            [7.62, 40.64],
            ['Text', 'R1 text L1'],
            ['Silkscreen', 'R1 text L33'],
            ['Text', 'R1 text L33']
        ],
        [
            [7.62, 43.18],
            ['Text', 'text L1'],
            ['Text', 'text L33']
        ],
        [
            [11.43, 25.146],
            ['Track', 'track L1']
        ],
        [
            [38.1, 20.32],
            ['Via', 'via']
        ],
        [
            [38.1, 10.16],
            ['Pad', 'J1 pad']
        ]
    ],
    Gerber: [
        [
            [10, 5],
            ['Track', 'top-copper line']
        ],
        [
            [22, 5],
            ['Zone', 'top-copper polygon']
        ],
        [
            [28, 5],
            ['Pad', 'top-copper rect'],
            ['Note', 'top-soldermask rect']
        ],
        [
            [32, 5],
            ['Pad', 'top-copper rect']
        ],
        [
            [24, 24],
            ['Pad', 'top-copper circle'],
            ['Drill hole', 'plated-drill circle']
        ],
        [
            [36, 4],
            ['Drill hole', 'nonplated-drill circle']
        ],
        [
            [4, 11],
            ['Silkscreen', 'top-silkscreen line']
        ],
        [
            [10, 7],
            ['Note', 'fabrication-layer line']
        ]
    ]
}

/**
 * Opens a made-up board.
 * @param {string} format Name of the format.
 * @returns {Promise<{ app: FakeBoardApp, id: string }>}
 */
async function openBoard(format) {
    if (format !== 'Gerber files') {
        const documents = await FakeViewerPage.open(
            FakeSliderBoards.files(format)
        )
        return { app: new FakeBoardApp(documents), id: documents[0].id }
    }
    const id = 'board'
    const app = await FakeGerberApp.open({
        [id]: FakeSliderBoards.files('Gerber')
    })
    app.choose('F_Mask')
    app.choose('F_Paste', { ctrlKey: true })
    app.choose('F_Fab', { ctrlKey: true })
    return { app, id }
}

/**
 * Moves the sliders of a board.
 * @param {{ app: FakeBoardApp, id: string }} board Opened board.
 * @param {{ [slider: string]: number }} opacities Shown percentages, in the order of the moves.
 * @returns {void}
 */
function slide({ app, id }, opacities) {
    app.set({ pcbObjectOpacities: { [id]: opacities } })
}

/**
 * Names the object that a shape of the drawing belongs to.
 * @param {any} shape Shape.
 * @returns {string}
 */
function nameOf(shape) {
    const row = shape.closest('[data-pcb-primitive-id]')
    if (row) {
        // Shapes of the same row have a number behind its name.
        const [name] = row.getAttribute('data-pcb-primitive-id').split(':')
        return shape.matches('.pcb-via__hole') ? name + ' hole' : name
    }
    if (shape.matches('.pcb-label')) {
        return shape.getAttribute('data-component-key') + ' text'
    }
    const [, role] =
        /gerber-role-([\w-]+)/.exec(
            shape.closest('.gerber-layer')?.getAttribute('class')
        ) || []
    if (role) return `${role} ${shape.localName}`

    const object =
        shape.closest('[data-primitive], .pcb-target, .pcb-board') || shape
    const kind = object.matches('.pcb-drawing--zone')
        ? 'zone'
        : object.getAttribute('data-primitive') ||
          /pcb-([\w-]+)/.exec(object.getAttribute('class'))?.[1]
    return [
        object.getAttribute('data-component'),
        kind === 'drawing' ? shape.localName : kind,
        object.getAttribute('data-layer-key')
    ]
        .filter(Boolean)
        .join(' ')
}

/**
 * Reads an opacity as a number, like a browser.
 * @param {SvgPaint} paint Rules of the page and the drawing.
 * @param {any} element Element that the opacity belongs to.
 * @param {string} [value] Number, variable, or product of both.
 * @returns {number}
 */
function numberOf(paint, element, value = '1') {
    const text = value.replace(
        /var\((--[\w-]+)(?:, ([^)]+))?\)/g,
        (_, name, fallback) =>
            numberOf(paint, element, paint.value(element, name) ?? fallback)
    )
    const [, first, second] = /^calc\((\S+) \* (\S+)\)$/.exec(text) || []
    return first ? first * second : Number(text)
}

/**
 * Tells how strong every shape of the drawing is.
 * @param {{ app: FakeBoardApp }} board Opened board.
 * @returns {{ name: string, colors: number[] }[]} Opacity of the painted colors of each shape, of its area and its line.
 */
function strengths({ app }) {
    const { drawing } = app
    const paint = new SvgPaint(SHEET, drawing)
    return drawing
        .querySelectorAll('path, line, rect, circle, polygon, text')
        .filter((shape) => !shape.closest('defs, mask, .svg-paint-cover'))
        .map((shape) => {
            let whole = 1
            for (let one = shape; one; one = one.parentElement) {
                whole *= numberOf(paint, one, paint.own(one, 'opacity'))
            }
            // A line has no area, and other shapes can state that.
            const painted = ['fill', 'stroke'].filter(
                (color) =>
                    !(color === 'fill' && shape.localName === 'line') &&
                    paint.value(shape, color) !== 'none'
            )
            return {
                name: nameOf(shape),
                colors: painted.map((color) => {
                    const value = paint.value(shape, `${color}-opacity`)
                    return whole * numberOf(paint, shape, value)
                })
            }
        })
}

/**
 * Checks that the lowest slider that reaches a shape tells which share of its
 * strength is left.
 * @param {ReturnType<typeof strengths>} before Strengths without sliders.
 * @param {ReturnType<typeof strengths>} after Strengths with the sliders.
 * @param {{ [slider: string]: RegExp }} reached Objects by slider.
 * @param {{ [slider: string]: number }} opacities Shown percentages.
 * @returns {void}
 */
function assertLowest(before, after, reached, opacities) {
    before.forEach(({ name, colors }, index) => {
        const lowest = Math.min(
            100,
            ...Object.entries(opacities)
                .filter(([slider]) => reached[slider]?.test(name))
                .map(([, value]) => value)
        )
        colors.forEach((color, kind) => {
            const strength = after[index].colors[kind]
            assert.ok(
                Math.abs(strength - (lowest / 100) * color) < 1e-9,
                `${name}: ${strength} instead of ${lowest} % of ${color}` +
                    ` with ${JSON.stringify(opacities)}`
            )
        })
    })
}

for (const [format, objects] of Object.entries(REACHED)) {
    test(`A slider reaches its objects and no others: ${format}`, async () => {
        const board = await openBoard(format)
        for (const side of ['top', 'bottom']) {
            slide(board, {})
            board.app.turn(side)
            const before = strengths(board)
            const reached = objects(side)
            for (const [slider, pattern] of Object.entries(reached)) {
                assert.ok(
                    before.some(({ name }) => pattern.test(name)),
                    [side, slider].join(' ')
                )
            }
            for (const slider of SLIDERS) {
                for (const opacity of [90, 50, 0]) {
                    const opacities = { [slider]: opacity }
                    slide(board, opacities)
                    assertLowest(before, strengths(board), reached, opacities)
                }
            }
        }
    })
}

/**
 * Finds sliders that reach the same objects.
 * @param {string} format Name of the format.
 * @param {{ name: string }[]} shapes Shapes of the drawing.
 * @returns {string[][]} Pairs of sliders.
 */
function pairsOf(format, shapes) {
    const reached = REACHED[format]('top')
    const sliders = Object.keys(reached)
    return sliders.flatMap((first, index) =>
        sliders
            .slice(index + 1)
            .filter((second) =>
                shapes.some(({ name }) =>
                    [first, second].every((slider) =>
                        reached[slider].test(name)
                    )
                )
            )
            .map((second) => [first, second])
    )
}

test('The lowest of several sliders counts, whichever moved last', async () => {
    for (const [format, objects] of Object.entries(REACHED)) {
        const board = await openBoard(format)
        const before = strengths(board)
        for (const [first, second] of pairsOf(format, before)) {
            for (const [high, low] of [
                [50, 0],
                [70, 30]
            ]) {
                for (const opacities of [
                    { [first]: high, [second]: low },
                    { [second]: low, [first]: high },
                    { [first]: low, [second]: high },
                    { [second]: high, [first]: low }
                ]) {
                    slide(board, opacities)
                    assertLowest(
                        before,
                        strengths(board),
                        objects('top'),
                        opacities
                    )
                }
            }
        }
    }
})

/**
 * Moves a slider of the sidebar and keeps holding it.
 * @param {{ app: FakeBoardApp }} board Opened board.
 * @param {string} slider Slider.
 * @param {number} opacity Percentage.
 * @returns {Promise<() => void>} Releases the slider.
 */
async function drag({ app }, slider, opacity) {
    const input = app.viewer.rail.querySelector(
        `[data-pcb-object-opacity-key="${slider}"]`
    )
    input.value = String(opacity)
    input.dispatch('input')
    // The drawing follows with the next frame.
    await new Promise((resolve) => setTimeout(resolve, 1))
    return () => input.dispatch('change')
}

test('A moving slider looks like it will after its release', async () => {
    for (const [format, objects] of Object.entries(REACHED)) {
        const board = await openBoard(format)
        board.app.set({ activeSidebarTab: 'objects' })
        const before = strengths(board)

        for (const [stored, slider, opacity] of [
            [{}, 'components-top', 50],
            [{}, 'silkscreen', 0],
            [{ tracks: 0 }, 'tracks', 50],
            [{ pads: 0 }, 'pads', 50],
            [{ silkscreen: 0 }, 'components-top', 50],
            [{ 'components-top': 0 }, 'pads', 50],
            [{ 'components-top': 0, 'solder-mask': 50 }, 'components-top', 80],
            [{ 'footprint-text': 40 }, 'silkscreen', 70],
            [{ 'components-top': 60, silkscreen: 20 }, 'silkscreen', 100],
            [{ holes: 40 }, 'pads', 70],
            [{ holes: 40, pads: 50 }, 'pads', 100],
            [{ holes: 40, pads: 50 }, 'holes', 100],
            [{ holes: 40, 'components-top': 50 }, 'holes', 0],
            [{ holes: 0, vias: 50 }, 'holes', 80],
            [{ tracks: 0 }, 'tracks', 100]
        ]) {
            const opacities = { ...stored, [slider]: opacity }
            slide(board, stored)
            const release = await drag(board, slider, opacity)
            assertLowest(before, strengths(board), objects('top'), opacities)

            release()
            assertLowest(before, strengths(board), objects('top'), opacities)
        }
    }
})

/**
 * Lists what a measured area around a place contains, without the board.
 * @param {FakeBoardApp} app App with an opened board.
 * @param {number[]} place Place in millimeters.
 * @param {number} radius Room on every side.
 * @returns {string[]} Names in front of the rows.
 */
function listedAround(app, [x, y], radius) {
    return app
        .selectArea([x - radius, y - radius], [x + radius, y + radius])
        .map(({ kind }) => kind)
        .filter((kind) => kind !== 'Board')
        .sort()
}

for (const [format, places] of Object.entries(LISTED)) {
    test(`A measured area leaves out what a slider hides: ${format}`, async () => {
        const board = await openBoard(format)
        const reached = {
            ...REACHED[format]('top'),
            ...(format === 'Gerber' && REACHED['Gerber files']())
        }
        for (const slider of ['', ...SLIDERS]) {
            slide(board, slider ? { [slider]: 0 } : {})
            for (const [place, ...rows] of places) {
                const isShown = ([, ...objects]) =>
                    objects.some((name) => !reached[slider]?.test(name))
                assert.deepEqual(
                    listedAround(board.app, place, 0.1),
                    rows
                        .filter(isShown)
                        .map(([kind]) => kind)
                        .sort(),
                    `${place} without ${slider}`
                )
            }
        }
    })
}

test('A measured area leaves out what a slider hides: CircuitJSON', async () => {
    const board = await openBoard('CircuitJSON')
    const reached = REACHED.CircuitJSON()
    // Every object has a square of the board for itself.
    const listed = ({ place }) => listedAround(board.app, place, 3)

    for (const side of ['top', 'bottom']) {
        slide(board, {})
        board.app.turn(side)
        const objects = FakeObjectRows.objects()
            .filter((object) => object.side !== OTHER_SIDE[side])
            .map((object) => ({ ...object, rows: listed(object) }))
        assert.ok(objects.every(({ rows }) => rows.length))

        for (const slider of SLIDERS) {
            slide(board, { [slider]: 0 })
            for (const object of objects) {
                assert.deepEqual(
                    listed(object),
                    reached[slider]?.test(object.name) ? [] : object.rows,
                    `${object.name} without ${slider}`
                )
            }
        }
    }
})
