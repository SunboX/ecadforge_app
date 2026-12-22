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
