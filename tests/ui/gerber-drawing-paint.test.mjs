import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = await readFile(
    new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
    'utf8'
)

/**
 * Reads how the drawing looks that the app shows.
 * @param {FakeGerberApp} app Operated app.
 * @param {string} selector Selector of shapes.
 * @param {string[]} properties Properties to read.
 * @returns {(string | undefined)[][]} Values of each shape.
 */
const paintOf = (app, selector, properties) => {
    const { drawing } = app
    const paint = new SvgPaint(SHEET, drawing)
    return drawing
        .querySelectorAll(selector)
        .map((shape) =>
            properties.map((property) => paint.value(shape, property))
        )
}

/**
 * Finds the files of the drawing that are faded or hidden.
 * @param {FakeGerberApp} app Operated app.
 * @returns {{ [role: string]: string }} Opacity by the role of the file.
 */
const faded = (app) => {
    const { drawing } = app
    const paint = new SvgPaint(SHEET, drawing)
    return Object.fromEntries(
        drawing
            .querySelectorAll('.gerber-layer')
            .map((layer) => [
                /gerber-role-([\w-]+)/.exec(layer.getAttribute('class'))[1],
                paint.own(layer, 'opacity')
            ])
            .filter(([, opacity = '1']) => opacity !== '1')
    )
}

test('Bends of the Gerber silkscreen are lines and no areas', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.round() })
    const ink = 'var(--pcb-component-text)'

    assert.deepEqual(
        ['arc', 'line', 'region', 'flash'].map((kind) =>
            paintOf(app, `.gerber-role-top-silkscreen .gerber-${kind}`, [
                'fill',
                'stroke'
            ])
        ),
        [
            [
                ['none', ink],
                ['none', ink]
            ],
            [['none', ink]],
            [[ink, ink]],
            [[ink, ink]]
        ]
    )
})

test('Slots of a Gerber package are as wide as their tool', async () => {
    const color = 'var(--pcb-via-hole-fill)'
    const edge = 'rgba(255, 255, 255, 0.72)'

    for (const format of ['Excellon', 'Gerber']) {
        const app = await FakeGerberApp.open({
            board: FakeGerberPackage.round(format)
        })
        const holes = '.gerber-role-plated-drill .gerber-drill'
        assert.deepEqual(
            paintOf(app, `${holes}:not(.gerber-slot)`, [
                'fill',
                'stroke',
                'stroke-width'
            ]),
            [
                [color, edge, '.08'],
                [color, edge, '.08']
            ],
            format
        )
        assert.deepEqual(
            paintOf(app, `${holes}.gerber-slot`, ['stroke', 'stroke-width']),
            [[color, '0.8']],
            format
        )
    }
})

test('A Gerber pad made of parts looks like a pad in one piece', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.shaped() })
    const paint = ['fill', 'fill-opacity', 'stroke-width']

    for (const side of ['top', 'bottom']) {
        app.turn(side)
        for (const role of ['top-copper', 'bottom-copper', 'top-silkscreen']) {
            const layer = `.gerber-role-${role}`
            const pads = paintOf(app, `${layer} .gerber-flash-circle`, paint)
            if (!pads.length) continue

            assert.deepEqual(
                paintOf(app, `${layer} .gerber-flash-macro`, paint),
                pads,
                `${role} from the ${side}`
            )
            const shapes = app.drawing.querySelectorAll(
                `${layer} .gerber-primitive`
            )
            assert.equal(shapes.length, 2, 'nothing lies above the pads')
        }
    }
})

test('The hole of a Gerber pad shows what lies below it', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.shaped() })
    const [pad] = app.drawing.querySelectorAll(
        '.gerber-role-top-copper .gerber-flash-macro'
    )

    // A triangle with a hole, a circle, and a bar.
    assert.equal(pad.getAttribute('d').match(/M/g).length, 4)
})

test('Hidden pads of a Gerber panel leave its tracks', async () => {
    const app = await FakeGerberApp.open({ board: FakeGerberPackage.panel() })
    const opacities = (selector) => {
        const paint = new SvgPaint(SHEET, app.drawing)
        return app.drawing.querySelectorAll(selector).map((shape) => {
            const own = []
            for (let place = shape; place; place = place.parentElement) {
                own.push(paint.own(place, 'opacity') ?? '1')
            }
            return own.every((value) => value === '1')
        })
    }

    app.set({ hiddenPcbObjects: { board: ['pads'] } })
    assert.deepEqual(opacities('.pcb-pad'), [false, false])
    assert.deepEqual(opacities('.pcb-track'), [true, true])
})

test('Switches and sliders reach the artwork of Gerber packages', async () => {
    for (const [key, name, role] of [
        ['silkscreen', 'F_SilkS', 'top-silkscreen'],
        ['silkscreen', 'B_SilkS', 'bottom-silkscreen'],
        ['solder-mask', 'F_Mask', 'top-soldermask'],
        ['solder-mask', 'B_Mask', 'bottom-soldermask'],
        ['solder-paste', 'F_Paste', 'top-paste'],
        ['solder-paste', 'B_Paste', 'bottom-paste']
    ]) {
        const app = await FakeGerberApp.open()
        app.choose('F_Cu')
        app.choose(name, { ctrlKey: true })
        assert.deepEqual(faded(app), {}, name)

        app.set({ pcbObjectOpacities: { board: { [key]: 40 } } })
        assert.deepEqual(faded(app), { [role]: '0.4' }, name)
        app.set({
            pcbObjectOpacities: {},
            hiddenPcbObjects: { board: [key] }
        })
        assert.deepEqual(faded(app), { [role]: '0' }, name)
    }
})

test('The silkscreen of a whole Gerber board can be switched off', async () => {
    const app = await FakeGerberApp.open()

    app.set({ hiddenPcbObjects: { board: ['silkscreen'] } })
    assert.deepEqual(faded(app), { 'top-silkscreen': '0' })
    app.turn('bottom')
    assert.deepEqual(faded(app), { 'bottom-silkscreen': '0' })
    app.set({ hiddenPcbObjects: {} })
    assert.deepEqual(faded(app), {})
})
