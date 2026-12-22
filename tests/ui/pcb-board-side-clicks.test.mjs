import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbViewController } from '../../src/ui/PcbViewController.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakePcbDrawing } from '../helpers/FakePcbDrawing.mjs'

const CLICK = { clientX: 100, clientY: 100 }

// An invented board from x 100 to 150 with a part on each side and one that
// goes through it.
const KICAD = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "NET_A")
 (gr_rect (start 100 80) (end 150 115) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (footprint "BOX" (layer "F.Cu") (at 112 90)
  (property "Reference" "R1" (at 0 -2) (layer "F.SilkS"))
  (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net 1 "NET_A")))
 (footprint "BOX" (layer "B.Cu") (at 118 104)
  (property "Reference" "R2" (at 0 2) (layer "B.SilkS"))
  (pad "1" smd rect (at 0 0) (size 1 1) (layers "B.Cu") (net 1 "NET_A")))
 (footprint "PIN" (layer "F.Cu") (at 142 98)
  (property "Reference" "J1" (at 0 -3) (layer "F.SilkS"))
  (pad "1" thru_hole circle (at 0 0) (size 2 2) (drill 1) (layers "*.Cu") (net 1 "NET_A"))))`

/**
 * Creates an invented Gerber layer with one pad.
 * @param {string} layer Layer function.
 * @param {number} x Pad position in millimeters.
 * @param {number} y Pad position in millimeters.
 * @returns {ArrayBuffer}
 */
function createGerberLayer(layer, x, y) {
    return new TextEncoder().encode(
        `%FSLAX46Y46*%\n%MOMM*%\n%TF.FileFunction,Copper,${layer}*%\n` +
            `%ADD10R,2.0X1.5*%\nD10*\nX${x}000000Y${y}000000D03*\nM02*\n`
    ).buffer
}

/**
 * Shows a board, moves one drawn point below the pointer, and clicks it.
 * @param {object} documentModel Loaded document.
 * @param {'top' | 'bottom'} side Shown side.
 * @param {{ x: number, y: number } | ((viewBox: number[]) => { x: number, y: number })} drawn Drawn point.
 * @param {number} size Height of the shown section, in units of the drawing.
 * @returns {{ parts: string[], hits: object[] }}
 */
function clickDrawnPoint(documentModel, side, drawn, size) {
    const parts = []
    const hits = []
    const listeners = new Map()
    let viewBox = ''
    let svg = null
    const createSvg = (markup) =>
        FakePcbDrawing.connect(
            {
                style: {},
                addEventListener() {},
                removeEventListener() {},
                setAttribute(name, value) {
                    if (name === 'viewBox') viewBox = value
                },
                getAttribute: (name) =>
                    name === 'viewBox' && viewBox ? viewBox : null,
                getBoundingClientRect: () => ({
                    left: 0,
                    top: 0,
                    width: 400,
                    height: 200
                }),
                closest: (selector) => (selector === '.pcb-svg' ? svg : null)
            },
            markup
        )
    const content = {
        ownerDocument: { addEventListener() {}, removeEventListener() {} },
        addEventListener: (type, listener) =>
            listeners.set(type, [...(listeners.get(type) || []), listener]),
        removeEventListener() {},
        querySelector: (selector) => (selector === '.pcb-svg' ? svg : null),
        querySelectorAll: () => [],
        get innerHTML() {
            return this.markup
        },
        set innerHTML(markup) {
            this.markup = markup
            svg = createSvg(markup)
        }
    }
    const controller = new PcbViewController(content, documentModel, {
        documentId: 'doc-1',
        side,
        onComponentSelectionChange: ({ componentKey }) =>
            parts.push(componentKey),
        onInteractionCandidatesChange: (change) => hits.push(change)
    })
    const point =
        typeof drawn === 'function'
            ? drawn(svg.getAttribute('viewBox').split(' ').map(Number))
            : drawn

    // The click lies at a quarter of the width and half of the height. The
    // shown section is not centered on the board, as after zooming.
    svg.setAttribute(
        'viewBox',
        [point.x - size / 2, point.y - size / 2, size * 2, size].join(' ')
    )
    for (const listener of listeners.get('click') || []) {
        listener({ target: svg, ...CLICK, preventDefault() {} })
    }
    controller.dispose()

    return { parts, hits }
}

test('clicks select the drawn KiCad part on both sides', () => {
    const board = EcadParserService.parseArrayBuffer(
        'made/board.kicad_pcb',
        new TextEncoder().encode(KICAD).buffer
    )

    // The bottom is mirrored between both edges: x turns into 250 - x.
    for (const [side, reference, x, y] of [
        ['top', 'R1', 112, 90],
        ['top', 'J1', 142, 98],
        ['top', '', 118, 104],
        ['bottom', 'R2', 132, 104],
        ['bottom', 'J1', 108, 98],
        ['bottom', '', 118, 104]
    ]) {
        const { parts } = clickDrawnPoint(board, side, { x, y }, 10)
        assert.deepEqual(parts, [reference], `${side} ${x}`)
    }
})

test('clicks select the drawn Altium part on both sides', () => {
    const part = (designator, x, y, side) => ({
        designator,
        footprint: 'BOX',
        side,
        pads: [{ name: '1', x, y }]
    })
    const board = EcadParserService.parseArrayBuffer(
        'made/board.PcbDoc',
        createNativePcbBuffer(
            [part('U1', 400, 300, 'top'), part('U2', 1500, 700, 'bottom')],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 2000, y: 0 },
                    { x: 2000, y: 1000 },
                    { x: 0, y: 1000 }
                ]
            }
        )
    )
    const placed = board.model.filter((row) => row.type === 'pcb_smtpad')
    const milPerMm = 1000 / 25.4

    assert.equal(placed.length, 2)
    for (const [index, side, reference] of [
        [0, 'top', 'U1'],
        [1, 'bottom', 'U2']
    ]) {
        // The bottom is mirrored between both edges: x turns into 2000 - x.
        const x = placed[index].x * milPerMm
        const drawn = {
            x: side === 'bottom' ? 2000 - x : x,
            y: placed[index].y * milPerMm
        }
        const { parts } = clickDrawnPoint(board, side, drawn, 200)
        assert.deepEqual(parts, [reference], side)
    }
})

test('clicks select the drawn one of two Altium parts on top of each other', () => {
    // The layers of this board have no names that tell their side.
    const part = (designator, side) => ({
        designator,
        footprint: 'BOX',
        side,
        pads: [{ name: '1', x: 400, y: 300 }]
    })
    const board = EcadParserService.parseArrayBuffer(
        'made/board.PcbDoc',
        createNativePcbBuffer([part('U1', 'top'), part('U2', 'bottom')], {
            outline: [
                { x: 0, y: 0 },
                { x: 2000, y: 0 },
                { x: 2000, y: 1000 },
                { x: 0, y: 1000 }
            ]
        })
    )
    const [pad] = board.model.filter((row) => row.type === 'pcb_smtpad')
    const milPerMm = 1000 / 25.4
    const x = pad.x * milPerMm
    const y = pad.y * milPerMm

    for (const [side, drawnX, reference] of [
        ['top', x, 'U1'],
        ['bottom', 2000 - x, 'U2']
    ]) {
        const { parts } = clickDrawnPoint(board, side, { x: drawnX, y }, 200)
        assert.deepEqual(parts, [reference], side)
    }
})

test('clicks hit the drawn Gerber pad on both sides', async () => {
    const { documents } = await EcadParserService.parseEntries(
        [
            {
                name: 'board.gtl',
                buffer: createGerberLayer('L1,Top', 15, 12)
            },
            {
                name: 'board.gbl',
                buffer: createGerberLayer('L2,Bot', 38, 22)
            }
        ],
        { worker: false }
    )
    const [board] = documents

    for (const [side, x, y] of [
        ['top', 15, 12],
        ['bottom', 38, 22]
    ]) {
        const { hits } = clickDrawnPoint(
            board,
            side,
            ([minX, minY, width, height]) => ({
                x: side === 'bottom' ? 2 * minX + width - x : x,
                y: 2 * minY + height - y
            }),
            4
        )
        assert.equal(hits.length, 1, side)
        assert.equal(hits[0].selectedCandidate.role, side + '-copper')
        assert.ok(Math.abs(hits[0].point.x - x) < 1e-6, side)
        assert.ok(Math.abs(hits[0].point.y - y) < 1e-6, side)
    }
})
