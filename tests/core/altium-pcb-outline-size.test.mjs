import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentSummary } from '../../src/core/ecad/EcadDocumentSummary.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { ViewerSidebarOverviewRenderer } from '../../src/ui/ViewerSidebarOverviewRenderer.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const RADIUS = 500
const CIRCLE = { x: RADIUS, y: RADIUS, radius: RADIUS }
const LEFT = { x: 0, y: RADIUS }
const RIGHT = { x: 2 * RADIUS, y: RADIUS }
const UPPER_HALF = { ...CIRCLE, startAngle: 0, endAngle: 180 }
const LOWER_HALF = { ...CIRCLE, startAngle: 180, endAngle: 0 }
const BOARDS = [
    [
        'round board',
        [
            { ...LEFT, arc: LOWER_HALF },
            { ...RIGHT, arc: UPPER_HALF }
        ],
        { width: 1000, height: 1000, center: [500, 500] }
    ],
    [
        'half round board',
        [LEFT, { ...RIGHT, arc: UPPER_HALF }],
        { width: 1000, height: 500, center: [500, 750] }
    ]
]

test('the size of Altium boards includes the arcs of their outline', () => {
    for (const [name, outline, { width, height, center }] of BOARDS) {
        const document = EcadParserService.parseArrayBuffer(
            'made/outline.PcbDoc',
            createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
                outline
            })
        )
        const { boardWidthMil, boardHeightMil } =
            EcadDocumentSummary.resolve(document)
        const { board } = EcadScene3dService.build(document)

        assert.deepEqual([boardWidthMil, boardHeightMil], [width, height], name)
        assert.match(
            ViewerSidebarOverviewRenderer.render(document, (key) => key),
            new RegExp(`${width} x ${height} mil`, 'u'),
            name
        )
        // The 3D view looks at the center.
        assert.deepEqual([board.centerX, board.centerY], center, name)
    }
})

test('Altium boards keep the narrow slots of their stored outline', () => {
    const slots = [200, 400, 600].flatMap((x) => [
        { x, y: 0 },
        { x, y: 200 },
        { x: x + 30, y: 200 },
        { x: x + 30, y: 0 }
    ])
    const outline = [
        { x: 0, y: 0 },
        ...slots,
        { x: 1000, y: 0 },
        { x: 1000, y: 1000 },
        { x: 0, y: 1000 }
    ]
    const document = EcadParserService.parseArrayBuffer(
        'made/slots.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
            outline
        })
    )
    const summary = EcadDocumentSummary.resolve(document)

    assert.deepEqual(
        [summary.boardWidthMil, summary.boardHeightMil],
        [1000, 1000]
    )
    // The outline repeats its first corner at the end.
    assert.equal(summary.outlineSegmentCount, outline.length + 1)
})

test('arcs count as one segment of the outline of Altium boards', () => {
    const document = EcadParserService.parseArrayBuffer(
        'made/corner.PcbDoc',
        createNativePcbBuffer([{ designator: 'U1', footprint: 'BOX' }], {
            outline: [
                { x: 0, y: 0 },
                { x: 1000, y: 0 },
                {
                    x: 1000,
                    y: 700,
                    arc: {
                        x: 700,
                        y: 700,
                        radius: 300,
                        startAngle: 0,
                        endAngle: 90
                    }
                },
                { x: 700, y: 1000 },
                { x: 0, y: 1000 }
            ]
        })
    )
    const board = document.model.find(({ type }) => type === 'pcb_board')

    assert.ok(board.outline.length > 6)
    assert.equal(EcadDocumentSummary.resolve(document).outlineSegmentCount, 6)
})
