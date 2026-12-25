import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakePadBoards } from '../helpers/FakePadBoards.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = await readFile(
    new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
    'utf8'
)

const NEAR = ['var(--pcb-copper-solid-fill)', '0.96']
const FAR = [
    'var(--pcb-subsurface-track-color)',
    'var(--pcb-opposite-pad-opacity)'
]
const DRILLED = ['var(--pcb-surface-track-color)', '0.96']

/** Color and strength of the pads in every place, seen from both sides. */
const COPPER = {
    top: {
        'on the top': NEAR,
        'on the bottom': FAR,
        'contact on the top': NEAR,
        'contact on the bottom': FAR,
        'inside of the board': FAR,
        drilled: DRILLED
    },
    bottom: {
        'on the top': FAR,
        'on the bottom': NEAR,
        'contact on the top': FAR,
        'contact on the bottom': NEAR,
        'inside of the board': FAR,
        drilled: DRILLED
    }
}

/**
 * Reads the copper of a pad. The lines of a pad of own shape are copper like
 * its areas, while the line around all others is only an edge.
 * @param {SvgPaint} paint Rules of the page and the drawing.
 * @param {any} pad Pad in the drawing.
 * @returns {string[][]} Color and strength of each area and line.
 */
const copperOf = (paint, pad) => {
    const isOwnShape = pad.localName === 'g'
    return (isOwnShape ? pad.children : [pad]).flatMap((part) =>
        (isOwnShape ? ['fill', 'stroke'] : ['fill'])
            .filter((property) => paint.value(part, property) !== 'none')
            .map((property) =>
                [property, `${property}-opacity`].map((name) =>
                    paint.value(part, name)
                )
            )
    )
}

test('KiCad pads look alike, whatever shape they have', async () => {
    const app = await FakeGerberApp.open({
        board: { 'made.kicad_pcb': FakePadBoards.all() }
    })

    for (const [side, places] of Object.entries(COPPER)) {
        app.turn(side)
        const { drawing } = app
        const paint = new SvgPaint(SHEET, drawing)
        for (const [place, copper] of Object.entries(places)) {
            for (const shape of FakePadBoards.SHAPES) {
                const name = `${place}, ${shape}`
                const pads = drawing.querySelectorAll(
                    `.pcb-pad[data-pad-number='${name}']`
                )
                assert.equal(pads.length, 1, name)

                const parts = copperOf(paint, pads[0])
                assert.ok(parts.length > 0, name)
                for (const part of parts) {
                    assert.deepEqual(part, copper, `${name} from the ${side}`)
                }
            }
        }
    }
})

test('KiCad pads fade alike while another part is chosen', async () => {
    const other = FakePartDocuments.footprint({ reference: 'R1', x: 100 })
    const app = await FakeGerberApp.open({
        board: { 'made.kicad_pcb': FakePadBoards.all([other]) }
    })
    app.set({ selectedPcbComponents: { board: 'R1' } })

    const { drawing } = app
    const paint = new SvgPaint(SHEET, drawing)
    for (const [place, copper] of Object.entries(COPPER.top)) {
        const strengths = FakePadBoards.SHAPES.map((shape) => {
            const pad = drawing.querySelector(
                `.pcb-pad[data-pad-number='${place}, ${shape}']`
            )
            return [
                paint.own(pad, 'opacity') ?? '1',
                ...new Set(copperOf(paint, pad).map(([, strength]) => strength))
            ]
                .filter((strength) => strength !== '1')
                .join(' ')
        })
        const expected = copper === FAR ? FAR[1] : '0.28'

        assert.deepEqual(
            strengths,
            FakePadBoards.SHAPES.map(() => expected),
            place
        )
    }
})
