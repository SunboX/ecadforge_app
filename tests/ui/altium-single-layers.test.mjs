import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeLayeredBoards } from '../helpers/FakeLayeredBoards.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

/** Sides of the board, with the outer layer that cannot be clicked from there. */
const SIDES = new Map([
    ['top', 32],
    ['bottom', 1]
])
const COPPER = [1, 2, 3, 32]
const MULTI_LAYER = 74
const LAYERS = [...COPPER, MULTI_LAYER]

/** Layers to hide: none, each one, two at a time, and all others than one. */
const CHOICES = [
    [],
    ...LAYERS.map((layer) => [layer]),
    ...LAYERS.flatMap((layer, index) =>
        LAYERS.slice(index + 1).map((other) => [layer, other])
    ),
    ...LAYERS.map((layer) => LAYERS.filter((other) => other !== layer))
]

/** What every copper layer has, and what only some of them have. */
const DRAWN = [
    ...['track', 'arc', 'fill', 'region', 'polygon'].flatMap((kind) =>
        COPPER.map((layer) => [`pcb-${kind}`, layer])
    ),
    ['pcb-pad__ring', 1],
    ['pcb-pad__ring', 32],
    ['pcb-pad__ring', MULTI_LAYER],
    ['pcb-via__pad', MULTI_LAYER]
]

/**
 * Opens a made-up board with two inner layers.
 * @param {string} naming Way in which the board names its layers.
 * @param {boolean} hasStack Whether the board lists the layers of its stack.
 * @returns {Promise<{ app: FakeBoardApp, names: Map<number, string>, hide: (layers: number[]) => void }>}
 */
async function openBoard(naming, hasStack) {
    const documents = await FakeViewerPage.open(
        FakeLayeredBoards.files(naming, hasStack)
    )
    const app = new FakeBoardApp(documents)
    const names = FakeLayeredBoards.layers(naming)

    return {
        app,
        names,
        hide: (layers) =>
            app.set({
                hiddenPcbLayers: {
                    [documents[0].id]: layers.map((layer) => names.get(layer))
                },
                selectedPcbComponents: {},
                selectedNets: {}
            })
    }
}

/**
 * Lists the copper that the drawing shows. Holes are left out, since they stay
 * open as long as any copper is shown.
 * @param {FakeBoardApp} app App with an opened board.
 * @returns {string[]} Kinds of the shapes and names of their layers.
 */
function shownCopper({ drawing }) {
    const paint = new SvgPaint('', drawing)
    const isShown = (element) =>
        !element ||
        (paint.own(element, 'display') !== 'none' &&
            isShown(element.parentElement))

    return ['path', 'line', 'rect', 'circle']
        .flatMap((shape) => drawing.querySelectorAll('.pcb-copper ' + shape))
        .filter(
            (shape) =>
                !shape.matches(
                    '.svg-paint-cover, .pcb-pad__hole, .pcb-via__hole'
                ) && isShown(shape)
        )
        .map((shape) =>
            [
                shape.getAttribute('class').split(' ')[0],
                shape
                    .closest('[data-layer-display-name]')
                    ?.getAttribute('data-layer-display-name')
            ].join(' on ')
        )
        .sort()
}

for (const naming of FakeLayeredBoards.namings) {
    for (const hasStack of [false, true]) {
        const kind = `${naming} names, ${hasStack ? 'with' : 'without'} a stack`

        test(`Every copper layer of an Altium board hides on its own: ${kind}`, async () => {
            const { app, names, hide } = await openBoard(naming, hasStack)

            for (const side of SIDES.keys()) {
                app.turn(side)
                for (const hidden of CHOICES) {
                    hide(hidden)
                    assert.deepEqual(
                        shownCopper(app),
                        DRAWN.filter(([, layer]) => !hidden.includes(layer))
                            .map(([shape, layer]) =>
                                [shape, names.get(layer)].join(' on ')
                            )
                            .sort(),
                        `${side}, hidden: ${hidden.join(', ')}`
                    )
                }
            }
        })
    }

    test(`Clicks reach the copper that is shown, and only this: ${naming} names`, async () => {
        const { app, hide } = await openBoard(naming, false)
        const places = FakeLayeredBoards.places()

        for (const [side, farLayer] of SIDES) {
            for (const hidden of CHOICES) {
                const shown = places.filter(
                    ({ layer }) => layer !== farLayer && !hidden.includes(layer)
                )
                const reached = places.filter(({ x, y }) => {
                    // A selected part turns the board to its own side.
                    hide(hidden)
                    app.turn(side)
                    return app.click(x, y).length
                })
                assert.deepEqual(
                    reached,
                    shown,
                    `${side}, hidden: ${hidden.join(', ')}`
                )
            }
        }
    })
}
