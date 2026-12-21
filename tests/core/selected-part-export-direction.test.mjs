import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/** Placements of the same footprint: straight, turned, and on the other side. */
const PLACEMENTS = [
    { angle: 0 },
    { angle: 30 },
    { angle: 90, isBottom: true },
    { angle: -30, isBottom: true }
]

/** Pads of a fake footprint as a KiCad library holds them, with `y` down. */
const PADS = [
    ['1', -2, -0.5, 0, 1, 0.5],
    ['2', 1.5, 0.6, 0, 1.6, 0.8]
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
 * Exports the part of a fake KiCad board for KiCad.
 * @param {object} placement Placement and further nodes of the footprint.
 * @returns {Promise<object>} Files of the export.
 */
async function exportKicad(placement) {
    return FakePartDocuments.export(
        'kicad',
        await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                FakePartDocuments.footprint(placement)
            ]),
            'made/part.kicad_sch': FakePartDocuments.sheet()
        })
    )
}

/**
 * Builds the rows of a board whose only part is not turned.
 * @param {string} software Name of the software that wrote the rows.
 * @param {1 | -1} down Whether `y` counts down (1) or up (-1).
 * @returns {object[]}
 */
function boardRows(software, down) {
    return [
        {
            type: 'source_project_metadata',
            name: 'made',
            software_used_string: software
        },
        {
            type: 'source_component',
            source_component_id: 'u1',
            name: 'U1',
            ftype: 'simple_chip',
            footprint: 'LAND'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_u1',
            source_component_id: 'u1',
            center: { x: 40, y: 30 },
            width: 5,
            height: 3,
            rotation: 0,
            layer: 'top'
        },
        ...PADS.map(([number, x, y, , width, height]) => ({
            type: 'pcb_smtpad',
            pcb_smtpad_id: 'pad_' + number,
            pcb_component_id: 'pcb_u1',
            layer: 'top',
            shape: 'rect',
            port_hints: [number],
            x: 40 + x,
            y: 30 + down * y,
            width,
            height
        }))
    ]
}

test('the board of an exported project holds the footprint of the library', async () => {
    for (const placement of PLACEMENTS) {
        const result = await exportKicad(placement)
        const path = result.paths.find((entry) => entry.endsWith('.kicad_pcb'))
        const placed = child(result.tree(path), 'footprint')
        const library = result.tree('kicad/LAND.kicad_mod')
        const name = JSON.stringify(placement)

        assert.equal(child(placed, 'layer')[1], 'F.Cu', name)
        for (const footprint of [placed, library]) {
            assert.deepEqual(
                rounded(FakePartDocuments.padsOf(footprint)),
                rounded([...FakePartDocuments.PADS]),
                name
            )
        }
    }
})

test('the fields of an exported footprint lie where its library has them', async () => {
    for (const placement of PLACEMENTS) {
        const result = await exportKicad(placement)
        const [reference] = children(
            result.tree('kicad/LAND.kicad_mod'),
            'property'
        ).filter((property) => property[1] === 'Reference')

        assert.deepEqual(
            rounded(child(reference, 'at').slice(1, 3)),
            [0, -3],
            JSON.stringify(placement)
        )
        assert.equal(child(reference, 'layer')[1], 'F.SilkS')
    }
})

test('a pad without a number stays without one', async () => {
    const result = await exportKicad({
        more: '(pad "" smd rect (at 0 4) (size 1 1) (layers "F.Cu" "F.Mask"))'
    })
    const pads = children(result.tree('kicad/LAND.kicad_mod'), 'pad')
    const [open] = pads.filter((pad) => child(pad, 'at')[2] === 4)

    assert.equal(open[1], '')
})

test('a footprint stands upright beside the symbol of other software', async () => {
    // The sheet names KiCad as its software, the board names another one.
    for (const [software, down] of [
        ['@tscircuit/core@0.0.1', -1],
        ['kicad-to-circuit-json', -1],
        ['Altium Designer', 1],
        ['kicad', 1]
    ]) {
        const documents = await FakePartDocuments.open({
            'made/part.json': JSON.stringify(boardRows(software, down)),
            'made/part.kicad_sch': FakePartDocuments.sheet()
        })
        const result = await FakePartDocuments.export('kicad', documents)
        const footprint = result.paths.find((path) =>
            /^kicad\/[^/]+\.kicad_mod$/u.test(path)
        )

        assert.deepEqual(
            rounded(FakePartDocuments.padsOf(result.tree(footprint))),
            PADS,
            software
        )
    }
})
