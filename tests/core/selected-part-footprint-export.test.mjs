import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import {
    PcbLibModelParser,
    PcbLibStreamExtractor
} from 'altium-toolkit/extensions'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { PADS } = FakePartDocuments

/** Placements of the same footprint: straight, turned, and on the other side. */
const PLACEMENTS = [
    { angle: 0 },
    { angle: 90 },
    { angle: 30 },
    { angle: 0, isBottom: true },
    { angle: -90, isBottom: true },
    { angle: -30, isBottom: true }
]

/**
 * Rounds numbers to a micrometer. KiCad files are off by a nanometer already.
 * @param {any} value Number, or a list with numbers in it.
 * @returns {any}
 */
function rounded(value) {
    if (Array.isArray(value)) return value.map(rounded)
    return typeof value === 'number' ? Number(value.toFixed(3)) + 0 : value
}

/**
 * Exports the footprint of a board that shows one part.
 * @param {string} format Target format.
 * @param {object} placement Placement of the footprint.
 * @param {object} [options] Options of the export.
 * @returns {Promise<object>}
 */
async function exportPlaced(format, placement, options) {
    return FakePartDocuments.export(
        format,
        await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                FakePartDocuments.footprint(placement)
            ])
        }),
        options
    )
}

test('a KiCad part export lays the footprint out as its library has it', async () => {
    for (const placement of PLACEMENTS) {
        const name = JSON.stringify(placement)
        const result = await exportPlaced('kicad', placement)
        const footprint = result.tree('kicad/LAND.kicad_mod')

        assert.equal(SExpressionTree.child(footprint, 'layer')[1], 'F.Cu', name)
        assert.deepEqual(
            rounded(FakePartDocuments.padsOf(footprint)),
            PADS,
            name
        )
        for (const pad of SExpressionTree.children(footprint, 'pad')) {
            if (pad[2] !== 'smd') continue
            assert.deepEqual(
                SExpressionTree.child(pad, 'layers').slice(1).sort(),
                ['F.Cu', 'F.Mask', 'F.Paste'],
                name
            )
        }
        const [line] = SExpressionTree.children(footprint, 'fp_line')
        assert.deepEqual(
            rounded(
                ['start', 'end'].map((end) =>
                    SExpressionTree.child(line, end).slice(1)
                )
            ),
            [
                [-3, -1.5],
                [2, -1.5]
            ],
            name
        )
        assert.equal(SExpressionTree.child(line, 'layer')[1], 'F.SilkS', name)
    }
})

test('an unplated hole stays a hole and becomes no pin', async () => {
    const result = await exportPlaced('kicad', {})
    const holes = SExpressionTree.children(
        result.tree('kicad/LAND.kicad_mod'),
        'pad'
    ).filter((pad) => pad[2] === 'np_thru_hole')

    assert.equal(holes.length, 1)
    assert.equal(holes[0][1], '')
    assert.deepEqual(
        SExpressionTree.child(holes[0], 'at').slice(1, 3),
        [2.5, -1]
    )
    const [pins] = FakePartDocuments.pinsOf(result.tree('kicad/LAND.kicad_sym'))
    assert.equal(pins.length, PADS.length)

    const rows = JSON.parse(
        (await exportPlaced('circuitjson', {})).text(
            'circuitjson/LAND.circuit.json'
        )
    )
    const ports = rows.filter((row) => row.type === 'pcb_port')
    assert.equal(ports.length, PADS.length)
    assert.equal(rows.filter((row) => row.type === 'pcb_hole').length, 1)
})

test('an unplated hole takes no pin from the pads around it', async () => {
    // The ids of holes count over the whole board, those of pads do not.
    for (const [neighbors, isFirst] of [
        [1, true],
        [1, false],
        [2, true],
        [2, false]
    ]) {
        const footprints = [
            ...Array.from({ length: neighbors }, (_, index) =>
                FakePartDocuments.footprint({
                    reference: 'U' + (index + 2),
                    x: 80 + 10 * index,
                    pads: []
                })
            ),
            FakePartDocuments.footprint(
                isFirst
                    ? {}
                    : {
                          pads: PADS.slice(1),
                          more: `(pad "1" smd rect (at ${PADS[0][1]} ${PADS[0][2]} ${PADS[0][3]})
                              (size ${PADS[0][4]} ${PADS[0][5]}) (layers "F.Cu"))`
                      }
            )
        ]
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board(footprints),
            'made/part.kicad_sch': FakePartDocuments.sheet()
        })
        const kicad = await FakePartDocuments.export('kicad', documents)
        const joined = await FakePartDocuments.export('circuitjson', documents)
        const rows = JSON.parse(joined.text('circuitjson/LAND.circuit.json'))
        const pins = rows.filter((row) => row.type === 'source_port')

        assert.deepEqual(
            rounded(
                FakePartDocuments.padsOf(kicad.tree('kicad/LAND.kicad_mod'))
            ),
            rounded([...PADS])
        )
        assert.equal(
            new Set(pins.map((pin) => pin.source_port_id)).size,
            pins.length
        )
        assert.equal(pins.length, PADS.length)
    }
})

test('openings without a number leave the numbers of the pads alone', async () => {
    for (const neighbors of [0, 1, 2]) {
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                ...Array.from({ length: neighbors }, (_, index) =>
                    FakePartDocuments.footprint({
                        reference: 'U' + (index + 2),
                        x: 80 + 10 * index,
                        pads: []
                    })
                ),
                FakePartDocuments.footprint({
                    pads: [],
                    more:
                        '(pad "" smd rect (at -1 0) (size 0.3 0.3) (layers "F.Paste"))' +
                        ' (pad "" smd rect (at 1 0) (size 0.3 0.3) (layers "F.Paste"))' +
                        ' (pad "1" smd rect (at -1 0) (size 1 2) (layers "F.Cu"))' +
                        ' (pad "2" smd rect (at 1 0) (size 1 2) (layers "F.Cu"))'
                })
            ]),
            'made/part.kicad_sch': FakePartDocuments.sheet()
        })
        const result = await FakePartDocuments.export('kicad', documents)

        assert.deepEqual(
            FakePartDocuments.padsOf(
                result.tree('kicad/LAND.kicad_mod')
            ).filter(([, , , , width]) => width === 1),
            [
                ['1', -1, 0, 0, 1, 2],
                ['2', 1, 0, 0, 1, 2]
            ]
        )
    }
})

test('pads with the same number belong to one pin', async () => {
    const pads = [
        ['1', -1, 0, 0, 1, 2],
        ['1', 1, 0, 0, 1, 2],
        ['2', 0, 2, 0, 1, 2]
    ]
    const kicad = await exportPlaced('kicad', { pads })
    const joined = await exportPlaced('circuitjson', { pads })
    const rows = JSON.parse(joined.text('circuitjson/LAND.circuit.json'))

    assert.deepEqual(
        FakePartDocuments.padsOf(kicad.tree('kicad/LAND.kicad_mod')).sort(),
        pads
    )
    const [pins] = FakePartDocuments.pinsOf(kicad.tree('kicad/LAND.kicad_sym'))
    assert.deepEqual(
        pins.map(([number]) => number),
        ['1', '2']
    )
    assert.equal(rows.filter((row) => row.type === 'source_port').length, 2)
})

test('pads on the other side of the board stay there', async () => {
    const [number, x, y, angle, width, height] = PADS[0]
    for (const isBottom of [false, true]) {
        const [own, other] = isBottom ? ['B', 'F'] : ['F', 'B']
        const flip = isBottom ? -1 : 1
        const result = await exportPlaced('kicad', {
            isBottom,
            pads: [],
            more: `(pad "${number}" smd rect (at ${x} ${flip * y} ${flip * angle})
                (size ${width} ${height}) (layers "${other}.Cu" "${other}.Mask"))`
        })
        const pads = SExpressionTree.children(
            result.tree('kicad/LAND.kicad_mod'),
            'pad'
        ).filter((pad) => pad[2] === 'smd')

        assert.equal(pads.length, 1)
        // The footprint lies on the front, so the other side is the back.
        assert.ok(
            SExpressionTree.child(pads[0], 'layers').includes('B.Cu'),
            'part on ' + own
        )
    }
})

test('an Altium part export has the pads of the library footprint', async () => {
    for (const placement of PLACEMENTS) {
        const result = await exportPlaced('altium', placement)
        const bytes = result.bytes('altium/LAND.PcbLib')
        const [footprint] = PcbLibModelParser.parse(
            'LAND.PcbLib',
            PcbLibStreamExtractor.extractFromArrayBuffer(
                bytes.buffer.slice(
                    bytes.byteOffset,
                    bytes.byteOffset + bytes.byteLength
                )
            )
        ).pcbLibrary.footprints
        const expected = [...PADS.map(([, x, y]) => [x, y]), [2.5, -1]]
        const millimeters = (value) => Number((value * 0.0254).toFixed(2)) + 0

        assert.deepEqual(
            footprint.pads
                .map(({ x, y }) => [millimeters(x), millimeters(y)])
                .sort((left, right) => left[0] - right[0]),
            // Altium counts upwards.
            expected
                .map(([x, y]) => [x, -y + 0])
                .sort((left, right) => left[0] - right[0]),
            JSON.stringify(placement)
        )
    }
})

test('the exported footprint shows each 3D body of the part once', async () => {
    const models = [
        ['first.step', '1 2 0.5', '1 1 1', '10 20 30'],
        ['second.step', '-1.5 0.4 0', '2 1 0.5', '0 0 90']
    ]
    const more = models
        .map(
            ([file, offset, scale, rotate]) =>
                `(model "\${KIPRJMOD}/${file}" (offset (xyz ${offset}))
                    (scale (xyz ${scale})) (rotate (xyz ${rotate})))`
        )
        .join(' ')
    const sessionAssets = models.map(([name]) => ({
        name,
        relativePath: 'made/' + name,
        format: 'step',
        file: new Blob([name])
    }))

    for (const placement of PLACEMENTS) {
        const name = JSON.stringify(placement)
        const result = await exportPlaced(
            'kicad',
            { ...placement, more },
            {
                service: new SelectedPartExportService({
                    modelMeshLoader: async () => ({
                        vertices: [
                            [0, 0, 0],
                            [100, 0, 0],
                            [0, 100, 0]
                        ],
                        faces: [[0, 1, 2]]
                    })
                }),
                options: { sessionAssets }
            }
        )
        const nodes = SExpressionTree.children(
            result.tree('kicad/LAND.kicad_mod'),
            'model'
        )
        assert.deepEqual(
            nodes.map((node) =>
                ['offset', 'scale', 'rotate'].map((field) =>
                    SExpressionTree.child(
                        SExpressionTree.child(node, field),
                        'xyz'
                    )
                        .slice(1)
                        .join(' ')
                )
            ),
            models.map(([, ...fields]) => fields),
            name
        )
        for (const node of nodes) {
            const path = node[1].replace('../', '')
            assert.ok(result.paths.includes(path), name + ' ' + path)
        }
        // The bodies put together stay in the archive.
        assert.ok(result.paths.includes('models/LAND-stitched.step'), name)
    }
})
