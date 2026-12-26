import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbMarkedObjectCss } from '../../src/core/PcbMarkedObjectCss.mjs'
import { PcbObjectVisibilityModel } from '../../src/core/PcbObjectVisibilityModel.mjs'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakePage } from '../helpers/FakePage.mjs'
import { FakeSliderBoards } from '../helpers/FakeSliderBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = await readFile(
    new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
    'utf8'
)
const SLIDERS = PcbObjectVisibilityModel.resolveObjectCategories().map(
    ({ key }) => key
)

/**
 * The objects that each slider reaches, by their names in the drawing: part,
 * kind, and layer. All other sliders reach none. R1 and J1 lie on the top, and
 * R2 lies on the bottom. A drawing of an Altium board does not name the parts
 * of the far side, but on its copper only parts have arcs and pads. Its holes
 * lie in the group of their pad or via. An area that KiCad fills beside the
 * copper follows the slider of its layer and that of the areas.
 */
const REACHED = {
    KiCad: () => ({
        'components-top': /^(R1|J1) /,
        'components-bottom': /^R2 /,
        tracks: /^(track|arc) /,
        vias: /^via /,
        pads: / pad( |$)/,
        holes: /-hole/,
        zones: /^zone /,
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
    })
}

/**
 * Opens a made-up board.
 * @param {string} format Name of the format.
 * @returns {Promise<{ app: FakeBoardApp, id: string }>}
 */
async function openBoard(format) {
    const documents = await FakeViewerPage.open(FakeSliderBoards.files(format))
    return { app: new FakeBoardApp(documents), id: documents[0].id }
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
    const object =
        shape.closest('[data-primitive], .pcb-target, .pcb-board') || shape
    return [
        object.getAttribute('data-component'),
        object.matches('.pcb-drawing--zone')
            ? 'zone'
            : object.getAttribute('data-primitive') ||
              object.getAttribute('class')?.replace('pcb-', ''),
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
        .querySelectorAll('path, line, rect, circle, text')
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

test('The lowest of several sliders counts, whichever moved last', async () => {
    const pairs = [
        ['components-top', 'silkscreen'],
        ['components-top', 'footprint-text'],
        ['components-top', 'solder-mask'],
        ['components-top', 'pads'],
        ['components-top', 'tracks'],
        ['silkscreen', 'footprint-text'],
        ['silkscreen', 'zones'],
        ['solder-mask', 'zones'],
        ['solder-mask', 'footprint-text']
    ]
    for (const [format, objects] of Object.entries(REACHED)) {
        const board = await openBoard(format)
        const before = strengths(board)
        for (const [first, second] of pairs) {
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

test('Only objects that can follow several sliders get rules for them', () => {
    const drawing = FakePage.mount(
        `<svg class="pcb-svg"><line class="pcb-track"/>
        <line class="pcb-track" data-component-side="top"/></svg>`
    )
    const paint = new SvgPaint(
        PcbMarkedObjectCss.render([{ key: 'tracks', opacity: 0.5 }], {
            tracks: ['.pcb-track']
        }),
        drawing
    )
    assert.deepEqual(
        drawing.children.map((line) =>
            numberOf(paint, line, paint.own(line, 'stroke-opacity'))
        ),
        [1, 0.5]
    )
})

test('Other formats keep their rules, and show at once what a slider brings back', async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeSliderBoards.files('KiCad')
    )
    for (const files of [
        { 'made/board.json': JSON.stringify(documentModel.model) },
        FakeGerberPackage.FILES
    ]) {
        const [{ id, documentModel }] = await FakeViewerPage.open(files)
        const app = new FakeBoardApp([{ id, documentModel }])
        app.set({ activeSidebarTab: 'objects' })
        assert.equal(
            app.drawing.querySelectorAll(
                '[data-component-side], [data-layer-role], .pcb-text, g.pcb-label'
            ).length,
            0
        )

        slide({ app, id }, { tracks: 0 })
        const hidden = strengths({ app })
        await drag({ app }, 'tracks', 50)
        assert.notDeepEqual(strengths({ app }), hidden)

        for (const [stored, slider] of [
            [{ tracks: 0 }, 'tracks'],
            // What another slider hides stays hidden.
            [{ silkscreen: 0 }, 'components-top'],
            [{ 'components-top': 0 }, 'silkscreen'],
            [{ 'components-top': 0, silkscreen: 0 }, 'components-top'],
            [{ holes: 0 }, 'pads'],
            [{ vias: 0, holes: 0 }, 'vias']
        ]) {
            for (const opacity of [50, 0]) {
                slide({ app, id }, stored)
                const release = await drag({ app }, slider, opacity)
                const moving = strengths({ app })
                release()
                assert.deepEqual(
                    moving,
                    strengths({ app }),
                    JSON.stringify([stored, slider, opacity])
                )
            }
        }
    }
})
