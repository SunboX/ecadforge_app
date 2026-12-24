import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbBoardFrame } from '../../src/core/PcbBoardFrame.mjs'
import { SvgTransformMatrix } from '../../src/core/SvgTransformMatrix.mjs'
import { FakePcbDrawing } from '../helpers/FakePcbDrawing.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const MIL_PER_MM = 1000 / 25.4
const BOUNDS = { minX: 2, minY: 3, maxX: 6, maxY: 5 }

/**
 * Compares points or boxes without the last digits of the calculation.
 * @param {Record<string, number>} actual Actual values.
 * @param {Record<string, number>} expected Expected values.
 * @returns {void}
 */
function assertClose(actual, expected) {
    for (const [name, value] of Object.entries(expected)) {
        assert.ok(
            Math.abs(actual[name] - value) < 1e-6,
            `${name}: ${actual[name]} instead of ${value}`
        )
    }
}

test('drawings in board coordinates and with y upwards keep millimeters', () => {
    const same = PcbBoardFrame.resolve('<svg class="pcb-svg"></svg>')
    assert.equal(same.unitsPerMm, 1)
    assert.deepEqual(same.toDrawing({ x: 2, y: 3 }), { x: 2, y: 3 })

    const flipped = PcbBoardFrame.resolve(
        '<svg class="pcb-svg" data-pcb-y-sum="20"></svg>'
    )
    assert.deepEqual(flipped.toDrawing({ x: 2, y: 3 }), { x: 2, y: 17 })
    assert.deepEqual(flipped.toBoard({ x: 2, y: 17 }), { x: 2, y: 3 })
    const drawn = { x: 2, y: 15, width: 4, height: 2 }
    assert.deepEqual(flipped.boundsToDrawing(BOUNDS), drawn)
    assert.deepEqual(flipped.boundsToBoard(drawn), BOUNDS)
})

test('drawings that are turned over by a group are followed', () => {
    for (const [group, transform, drawn] of [
        ['pcb-scene', 'translate(50 0) scale(-1 1)', { x: 48, y: 3 }],
        [
            'gerber-coordinate-space',
            'translate(0 40) scale(1 -1)',
            { x: 2, y: 37 }
        ],
        [
            'gerber-coordinate-space',
            'translate(50 40) scale(-1 -1)',
            { x: 48, y: 37 }
        ]
    ]) {
        const markup = `<svg class="pcb-svg"><g class="${group}" transform="${transform}"></g></svg>`
        // The page hands over the shown node instead of the markup.
        const node = FakePcbDrawing.node(markup)

        for (const drawing of [markup, node]) {
            const frame = PcbBoardFrame.resolve(drawing)
            assert.equal(frame.unitsPerMm, 1)
            assertClose(frame.toDrawing({ x: 2, y: 3 }), drawn)
            assertClose(frame.toBoard(drawn), { x: 2, y: 3 })
            assertClose(
                frame.boundsToBoard(frame.boundsToDrawing(BOUNDS)),
                BOUNDS
            )
        }
    }
})

test('frames are equal when drawings show the board at the same place', () => {
    const frame = (group, transform) =>
        PcbBoardFrame.resolve(
            `<svg class="pcb-svg"><g class="${group}" transform="${transform}"></g></svg>`
        )
    const top = 'translate(0 40) scale(1 -1)'
    const gerber = frame('gerber-coordinate-space', top)

    assert.equal(gerber.equals(frame('gerber-coordinate-space', top)), true)
    for (const other of [
        frame('gerber-coordinate-space', 'translate(0 41) scale(1 -1)'),
        frame('gerber-coordinate-space', 'translate(50 40) scale(-1 -1)'),
        PcbBoardFrame.resolve('<svg class="pcb-svg"></svg>')
    ]) {
        assert.equal(gerber.equals(other), false)
        assert.equal(other.equals(gerber), false)
    }
})

test('native Altium drawings count in mils and mirror the bottom', () => {
    const documentModel = EcadParserService.parseArrayBuffer(
        'made/board.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
            outline: [
                { x: 1000, y: 500 },
                { x: 3000, y: 500 },
                { x: 3000, y: 1500 },
                { x: 1000, y: 1500 }
            ]
        })
    )
    const { boardOutline } =
        EcadRendererService.resolvePcbNativeModel(documentModel).pcb
    const leftEdge = { x: boardOutline.minX / MIL_PER_MM, y: 0 }
    const rightEdge = boardOutline.minX + boardOutline.widthMil

    const top = PcbBoardFrame.resolve(
        EcadRendererService.renderPcb(documentModel, { side: 'top' }),
        documentModel
    )
    const bottom = PcbBoardFrame.resolve(
        EcadRendererService.renderPcb(documentModel, { side: 'bottom' }),
        documentModel
    )

    assert.ok(Math.abs(top.unitsPerMm - MIL_PER_MM) < 1e-9)
    assert.ok(Math.abs(bottom.unitsPerMm - MIL_PER_MM) < 1e-9)
    assertClose(top.toDrawing(leftEdge), { x: boardOutline.minX, y: 0 })
    assertClose(bottom.toDrawing(leftEdge), { x: rightEdge, y: 0 })
    assertClose(bottom.toBoard({ x: rightEdge, y: 0 }), leftEdge)
    assertClose(bottom.boundsToDrawing(BOUNDS), {
        width: 4 * MIL_PER_MM,
        height: 2 * MIL_PER_MM
    })
})

test('a native Altium drawing without an outline is not mirrored', () => {
    const documentModel = { kind: 'pcb', pcb: { components: [], pads: [] } }
    const bottom = PcbBoardFrame.resolve(
        '<svg class="pcb-svg pcb-svg--altium pcb-svg--bottom"></svg>',
        documentModel
    )

    assertClose(bottom.toDrawing({ x: 2.54, y: 5.08 }), { x: 100, y: 200 })
    assertClose(bottom.toBoardUnits({ x: 100, y: 200 }), { x: 100, y: 200 })
})

test('transform lists are read in their order', () => {
    const matrix = SvgTransformMatrix.parse('translate(50 40) scale(-1 1)')
    const inverse = SvgTransformMatrix.invert(matrix)

    assert.deepEqual([...matrix], [-1, 0, 0, 1, 50, 40])
    assertClose(
        SvgTransformMatrix.multiply(matrix, inverse),
        SvgTransformMatrix.IDENTITY
    )
    assert.deepEqual(
        SvgTransformMatrix.ofGroup(
            '<svg><g class="other" transform="scale(2)"></g><g class="pcb-scene" transform="translate(50 40) scale(-1 1)"></g></svg>',
            'pcb-scene'
        ),
        matrix
    )
    assert.equal(SvgTransformMatrix.ofGroup('<svg></svg>', 'pcb-scene'), null)
})
