import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbLibModelParser,
    PcbLibStreamExtractor
} from 'altium-toolkit/extensions'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { SelectedPartKicadExportAdapter } from '../../src/core/SelectedPartKicadExportAdapter.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from '../helpers/FakeNativePcbDrawings.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254
const [TOP, BOTTOM, TOP_PASTE, BOTTOM_PASTE, MECHANICAL_12] = [
    1, 32, 35, 36, 68
]

/** Place of the part on the fake board in mil. */
const PLACE = 100

/**
 * Opens a fake native Altium board. Its part has a copper line and, on layers
 * without copper, round pads. On the bottom it is seen through the board.
 * @param {'top' | 'bottom'} side Side of the part.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function openPart(side) {
    const isTop = side === 'top'
    const at = (x, y) => ({ x: PLACE + (isTop ? x : -x), y: PLACE + y })
    const round = { name: '', isRound: true }
    const paste = isTop ? TOP_PASTE : BOTTOM_PASTE
    const pads = [
        { name: '1', ...at(0, 0), sizes: [40] },
        { ...round, ...at(100, 0), layer: MECHANICAL_12, sizes: [20] },
        { ...round, ...at(200, 0), layer: MECHANICAL_12, sizes: [[60, 20]] },
        { ...round, ...at(300, 0), layer: paste, sizes: [30] },
        { ...round, ...at(400, 0), layer: paste, sizes: [[20, 50]] }
    ]
    const line = [at(0, 0), at(0, 80)].map(({ x, y }) => [x, y])
    const layer = isTop ? TOP : BOTTOM
    return FakePartDocuments.open({
        'made/part.PcbDoc': new Uint8Array(
            createNativePcbBuffer(
                [{ designator: 'U1', footprint: 'LAND', side, pads }],
                {
                    records: {
                        Tracks6: [
                            FakeNativePcbDrawings.track(
                                { layer, width: 8 },
                                line
                            )
                        ]
                    }
                }
            )
        )
    })
}

/**
 * Exports the part and finds one file of it.
 * @param {string} format Target format.
 * @param {object[]} documents Opened documents.
 * @param {RegExp} name Pattern of the path.
 * @returns {Promise<{ result: object, path: string }>}
 */
async function exported(format, documents, name) {
    const result = await FakePartDocuments.export(format, documents)
    return { result, path: result.paths.find((path) => name.test(path)) }
}

/**
 * Compares lengths up to a hundredth of a mil.
 * @param {number[]} actual Lengths in mil.
 * @param {number[]} expected Lengths in mil.
 * @returns {void}
 */
function assertLengths(actual, expected) {
    assert.equal(actual.length, expected.length)
    for (const [index, value] of expected.entries()) {
        assert.ok(
            Math.abs(actual[index] - value) < 0.01,
            JSON.stringify([actual, expected])
        )
    }
}

for (const side of ['top', 'bottom']) {
    test('KiCad footprints keep round pads and copper: ' + side, async () => {
        const { result, path } = await exported(
            'kicad',
            await openPart(side),
            /^kicad\/[^/]+\.kicad_mod$/u
        )
        const footprint = result.tree(path)
        const mil = (node, ...names) =>
            names.flatMap((name) =>
                child(node, name)
                    .slice(1, 3)
                    .map((value) => Number(value) / MILLIMETERS)
            )
        const on = (type, layer) =>
            children(footprint, type).filter(
                (node) => child(node, 'layer')[1] === layer
            )
        const width = (node) => mil(child(node, 'stroke'), 'width')

        const [circle] = on('fp_circle', 'User.12')
        assertLengths(mil(circle, 'center', 'end'), [100, 0, 110, 0])
        assert.equal(child(circle, 'fill')[1], 'solid')
        const [pill] = on('fp_line', 'User.12')
        assertLengths(
            mil(pill, 'start', 'end').sort((left, right) => left - right),
            [0, 0, 180, 220]
        )
        assertLengths(width(pill), [20])
        assert.equal(children(footprint, 'fp_rect').length, 0)

        const [trace] = on('fp_line', 'F.Cu')
        assertLengths(mil(trace, 'start', 'end'), [0, 0, 0, -80])
        assertLengths(width(trace), [8])

        const pastes = children(footprint, 'pad').filter(
            (pad) => child(pad, 'layers').slice(1).join() === 'F.Paste'
        )
        assert.deepEqual(
            pastes.map((pad) => pad[3]),
            ['circle', 'roundrect']
        )
        // A pad whose corners are as round as they can be has round ends.
        assert.equal(Number(child(pastes[1], 'roundrect_rratio')[1]), 0.5)
    })

    test('Altium footprints keep round pads and copper: ' + side, async () => {
        const { result, path } = await exported(
            'altium',
            await openPart(side),
            /\.PcbLib$/u
        )
        const { pcbLibrary } = PcbLibModelParser.parse(
            'made.PcbLib',
            PcbLibStreamExtractor.extractFromArrayBuffer(
                result.bytes(path).slice().buffer
            )
        )
        const [footprint] = pcbLibrary.footprints
        const on = (items, layer) =>
            items.filter(({ layerId }) => layerId === layer)
        const disc = ({ x, y, radius, width }) => [x, y, radius + width / 2]
        const line = ({ x1, y1, x2, y2, width }) => [x1, y1, x2, y2, width]

        assert.equal(footprint.pads.length, 1)
        assert.equal(footprint.fills.length, 0)
        assertLengths(disc(on(footprint.arcs, MECHANICAL_12)[0]), [100, 0, 10])
        assertLengths(disc(on(footprint.arcs, TOP_PASTE)[0]), [300, 0, 15])
        assertLengths(
            line(on(footprint.tracks, MECHANICAL_12)[0]),
            [180, 0, 220, 0, 20]
        )
        assertLengths(
            line(on(footprint.tracks, TOP_PASTE)[0]),
            [400, -15, 400, 15, 20]
        )
        assertLengths(line(on(footprint.tracks, TOP)[0]), [0, 0, 0, 80, 8])
    })
}

/**
 * Verifies rows of other programs, which state shapes that Altium boards lack.
 */
test('Altium footprints keep round corners and leave out paste of pads', async () => {
    const own = { pcb_component_id: 'part', layer: 'top' }
    const pad = { shape: 'rect', x: 0, y: 0, width: 1, height: 1 }
    const rows = [
        {
            type: 'source_component',
            source_component_id: 'source',
            ftype: 'simple_chip',
            name: 'U1'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'part',
            source_component_id: 'source',
            center: { x: 0, y: 0 },
            layer: 'top',
            rotation: 0,
            width: 4,
            height: 4
        },
        { type: 'pcb_smtpad', pcb_smtpad_id: 'pad', ...own, ...pad },
        {
            type: 'pcb_solder_paste',
            pcb_solder_paste_id: 'paste',
            pcb_smtpad_id: 'pad',
            ...own,
            ...pad
        },
        {
            type: 'pcb_solder_paste',
            pcb_solder_paste_id: 'same',
            ...own,
            ...pad
        },
        {
            type: 'pcb_silkscreen_rect',
            pcb_silkscreen_rect_id: 'corners',
            ...own,
            center: { x: 0, y: 0 },
            width: 4,
            height: 2,
            corner_radius: 0.5,
            is_filled: true
        }
    ]
    const documents = await FakePartDocuments.open({
        'made/part.circuit.json': JSON.stringify(rows)
    })
    const { result, path } = await exported('altium', documents, /\.PcbLib$/u)
    const { pcbLibrary } = PcbLibModelParser.parse(
        'made.PcbLib',
        PcbLibStreamExtractor.extractFromArrayBuffer(
            result.bytes(path).slice().buffer
        )
    )
    const [footprint] = pcbLibrary.footprints
    const [area, ...others] = footprint.regions

    assert.equal(others.length, 0)
    assert.equal(footprint.fills.length, 0)
    assert.equal(area.layerId, 33)
    assert.ok(area.points.length > 20)
    const reach = Math.max(...area.points.map(({ x, y }) => x + y))
    // The corner of the rectangle would be three millimeters away.
    assert.ok(reach * MILLIMETERS < 2.75)
})

/**
 * Verifies holes without copper, which KiCad opens only with a size.
 */
test('native parts have no pads of the size zero', () => {
    const pad = { designator: '1', x: 0, y: 0, width: 0, height: 0 }
    const { footprint } = SelectedPartKicadExportAdapter.adapt(
        {
            designator: 'U1',
            footprint: {
                name: 'Made_Up',
                component: { x: 0, y: 0 },
                pads: [{ ...pad, holeDiameter: 100, shape: 'rect' }, pad]
            }
        },
        'Made_Up'
    )
    const pads = children(footprint.rawNode, 'pad')

    assert.equal(pads.length, 1)
    assert.equal(pads[0][3], 'circle')
    assert.deepEqual(child(pads[0], 'size').slice(1).map(Number), [2.54, 2.54])
})
