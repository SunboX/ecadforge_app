import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbBoardArtworkStyles } from '../../src/core/PcbBoardArtworkStyles.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakePadBoards } from '../helpers/FakePadBoards.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const rule = (selectorText) => ({
    selectorText,
    cssText: selectorText + '{stroke-width:1;}'
})

test('pictures take the drawing rules of the linked stylesheets', () => {
    const css = PcbBoardArtworkStyles.render({
        styleSheets: [
            {
                href: 'https://app.invalid/style.css',
                cssRules: [
                    {
                        styleSheet: {
                            cssRules: [rule('.pcb-track'), rule('.menu')]
                        }
                    },
                    rule('.gerber-line'),
                    { cssText: '@font-face{}' }
                ]
            },
            // What the user hides in the view stands in style elements.
            { href: null, cssRules: [rule('.pcb-pad')] },
            {
                href: 'https://other.invalid/style.css',
                get cssRules() {
                    throw new Error('not readable')
                }
            }
        ]
    })

    assert.ok(css.startsWith('.pcb-track{stroke-width:1;}\n.gerber-line{'))
    assert.equal(css.includes('.menu{'), false)
    assert.equal(css.includes('.pcb-pad{'), false)
})

test('the colors of a board win without a page', () => {
    const css = PcbBoardArtworkStyles.render(null)

    assert.match(css, /--pcb-board-fill:#3f9a76;/u)
    assert.match(
        css,
        /\.pcb-copper--subsurface,[^{]*\{display:none!important;\}/u
    )
})

test('pictures of KiCad boards hide the copper of the other side and of inner layers', () => {
    const css = PcbBoardArtworkStyles.render(null)

    for (const [side, other] of [
        ['top', 'B.Cu'],
        ['bottom', 'F.Cu']
    ]) {
        const view = `.pcb-svg--kicad.pcb-svg--${side}`
        assert.ok(css.includes(`${view} [data-layer='${other}']`), side)
        assert.ok(
            css.includes(`${view} [data-layer^='In'][data-layer$='.Cu']`),
            side
        )
    }
})

test('pictures of KiCad boards show texts on copper in the color of copper', () => {
    assert.match(
        PcbBoardArtworkStyles.render(null),
        /\.pcb-svg--kicad \.pcb-label\[data-layer\$='\.Cu'\]\{stroke:#edcf62!important;\}/u
    )
})

test('pictures of KiCad boards show pads on the face where they lie', async () => {
    const app = await FakeGerberApp.open({
        board: { 'made.kicad_pcb': FakePadBoards.all() }
    })
    const shown = {
        top: ['on the top', 'contact on the top', 'drilled'],
        bottom: ['on the bottom', 'contact on the bottom', 'drilled']
    }

    for (const [side, places] of Object.entries(shown)) {
        app.turn(side)
        const { drawing } = app
        const paint = new SvgPaint(PcbBoardArtworkStyles.render(null), drawing)
        const pads = drawing
            .querySelectorAll('.pcb-pad[data-pad-number]')
            .filter((pad) => paint.own(pad, 'display') !== 'none')
            .map((pad) => pad.getAttribute('data-pad-number'))

        assert.deepEqual(
            pads.sort(),
            places
                .flatMap((place) =>
                    FakePadBoards.SHAPES.map((shape) => `${place}, ${shape}`)
                )
                .sort(),
            side
        )
    }
})
