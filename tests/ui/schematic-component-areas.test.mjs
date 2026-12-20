import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicComponentHighlightRenderer } from '../../src/ui/SchematicComponentHighlightRenderer.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { FakeSchematicRows as Rows } from '../helpers/FakeSchematicRows.mjs'
import { SchematicAreaProbe as Probe } from '../helpers/SchematicAreaProbe.mjs'

/**
 * Verifies a symbol can be picked over its whole drawing, although its origin
 * lies in a corner of it.
 */
test('a symbol with a rectangle is covered with its pins', () => {
    const extent = [60, 80, 190, 140]
    const documentModel = Rows.document(
        Rows.component('U1', [{ id: 'part', x: 80, y: 140 }]),
        Rows.rect('part', 80, 80, 80, 60),
        Rows.pin('U1', 1, 80, 100, 'left', { pin_length: 20 }),
        Rows.pin('U1', 2, 160, 120, 'right', { pin_length: 30 })
    )
    const markup = SchematicViewRenderer.render(documentModel, 'U1')

    Probe.assertCovered(markup, 'U1', extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
    assert.equal(Probe.frames(markup).length, 1)
})

/**
 * Verifies a symbol without a body is covered over its lines, half of their
 * width included.
 */
test('a symbol of lines only is covered', () => {
    const extent = [97, 47, 163, 73]
    const documentModel = Rows.document(
        Rows.component('R1', [{ id: 'part', x: 100, y: 60 }]),
        Rows.line('part', [100, 60], [120, 50], 6),
        Rows.line('part', [120, 50], [140, 70], 6),
        Rows.line('part', [140, 70], [160, 60], 6)
    )
    const markup = SchematicViewRenderer.render(documentModel, 'R1')

    Probe.assertCovered(markup, 'R1', extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
})

/**
 * Verifies a turned symbol is covered where its rows stand on the sheet.
 */
test('a turned symbol is covered as it stands on the sheet', () => {
    const extent = [80, 80, 120, 180]
    const documentModel = Rows.document(
        Rows.component('U2', [{ id: 'part', x: 100, y: 100 }], {
            rotation: 90
        }),
        Rows.rect('part', 80, 100, 40, 60),
        Rows.pin('U2', 1, 90, 100, 'up', { pin_length: 20 }),
        Rows.pin('U2', 2, 110, 160, 'down', { pin_length: 20 })
    )
    const markup = SchematicViewRenderer.render(documentModel, 'U2')

    Probe.assertCovered(markup, 'U2', extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
})

/**
 * Verifies the parts of one component keep areas of their own, each with its
 * own pins, and that nothing spans the sheet between them.
 */
test('every part of a multi-part component has its own area', () => {
    const first = [30, 40, 80, 80]
    const second = [290, 200, 360, 240]
    const documentModel = Rows.document(
        Rows.component('U3', [
            { id: 'part_a', x: 50, y: 80 },
            { id: 'part_b', x: 310, y: 240 }
        ]),
        Rows.rect('part_a', 50, 40, 30, 40),
        Rows.rect('part_b', 310, 200, 50, 40),
        Rows.pin('U3', 1, 50, 60, 'left', {
            pin_length: 20,
            schematic_component_id: 'part_a'
        }),
        Rows.pin('U3', 2, 310, 220, 'left', {
            pin_length: 20,
            schematic_component_id: 'part_b'
        })
    )
    const markup = SchematicViewRenderer.render(documentModel, 'U3')
    const frames = Probe.frames(markup)

    Probe.assertCovered(markup, 'U3', first)
    Probe.assertCovered(markup, 'U3', second)
    assert.equal(Probe.pick(markup, 200, 150), '')
    assert.equal(frames.length, 2)
    Probe.assertFramed(frames[0], first)
    Probe.assertFramed(frames[1], second)
})

/**
 * Verifies pins and rows that could belong to several parts do not stretch any
 * of them over the sheet.
 */
test('rows of an unknown part leave the areas of all parts alone', () => {
    const parts = [
        { id: 'part_a', x: 50, y: 60 },
        { id: 'part_b', x: 310, y: 220 }
    ]
    const withLoosePins = SchematicViewRenderer.render(
        Rows.document(
            Rows.component('U3', parts),
            Rows.rect('part_a', 50, 40, 30, 40),
            Rows.rect('part_b', 310, 200, 50, 40),
            Rows.pin('U3', 1, 50, 60, 'left', { pin_length: 20 }),
            Rows.pin('U3', 2, 310, 220, 'left', { pin_length: 20 })
        )
    )
    const withSharedId = SchematicViewRenderer.render(
        Rows.document(
            Rows.component(
                'U4',
                parts.map((part) => ({ ...part, id: 'shared' }))
            ),
            Rows.rect('shared', 50, 40, 30, 40),
            Rows.rect('shared', 310, 200, 50, 40)
        )
    )

    for (const [markup, key] of [
        [withLoosePins, 'U3'],
        [withSharedId, 'U4']
    ]) {
        assert.equal(Probe.pick(markup, 50, 60), key)
        assert.equal(Probe.pick(markup, 310, 220), key)
        assert.equal(Probe.pick(markup, 200, 150), '')
    }
    Probe.assertCovered(withLoosePins, 'U3', [50, 40, 80, 80])
    Probe.assertCovered(withLoosePins, 'U3', [310, 200, 360, 240])
})

/**
 * Verifies graphics of the sheet itself, which name no part, do not count for a
 * part that has no id to be named by.
 */
test('graphics of the sheet do not belong to a part without an id', () => {
    const markup = SchematicComponentHighlightRenderer.inject(
        '<svg class="schematic-svg"></svg>',
        {
            schema: 'ecad-toolkit.document.v1',
            model: [
                ...Rows.component('U5', [{ id: undefined, x: 50, y: 60 }]),
                Rows.line(undefined, [20, 150], [380, 150]),
                Rows.line(undefined, [200, 20], [200, 280])
            ]
        },
        ''
    )

    assert.equal(Probe.pick(markup, 50, 60), 'U5')
    assert.equal(Probe.pick(markup, 200, 150), '')
})

/**
 * Verifies the symbol of a child sheet can be picked over its whole box and is
 * framed by it.
 */
test('a sheet symbol is covered', () => {
    const extent = [100, 60, 260, 160]
    const documentModel = Rows.document({
        type: 'schematic_sheet_symbol',
        schematic_sheet_symbol_id: 'symbol',
        name: 'CHILD',
        source_file_name: 'child.sheet',
        center: { x: 180, y: 110 },
        width: 160,
        height: 100
    })
    const markup = SchematicViewRenderer.render(documentModel, 'CHILD')

    Probe.assertCovered(markup, 'CHILD', extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
})

/**
 * Verifies a part that only shows texts is covered over them, while the texts
 * beside a drawn symbol do not enlarge its area.
 */
test('texts stand in for a symbol without graphics', () => {
    const documentModel = Rows.document(
        Rows.component('X1', [{ id: 'note', x: 60, y: 60 }]),
        Rows.text('note', 'X1', 200, 40),
        Rows.text('note', 'TURNED', 300, 140, { rotation: -90 }),
        Rows.component('R1', [{ id: 'drawn', x: 100, y: 200 }]),
        Rows.line('drawn', [100, 200], [140, 200]),
        Rows.text('drawn', 'R1', 100, 180)
    )
    const markup = SchematicViewRenderer.render(documentModel, 'X1')

    assert.equal(Probe.pick(markup, 205, 38), 'X1')
    assert.equal(Probe.pick(markup, 297, 100), 'X1')
    assert.equal(Probe.pick(markup, 60, 60), '')
    Probe.assertCovered(markup, 'R1', [100, 200, 140, 200])
    assert.equal(Probe.pick(markup, 105, 178), '')
})

/**
 * Verifies a part that draws nothing at all stays selectable at its origin.
 */
test('a part without any drawing keeps a small area at its origin', () => {
    const markup = SchematicViewRenderer.render(
        Rows.document(Rows.component('X2', [{ id: 'bare', x: 60, y: 60 }])),
        'X2'
    )

    assert.equal(Probe.pick(markup, 60, 60), 'X2')
    assert.equal(Probe.pick(markup, 80, 60), '')
    Probe.assertFramed(Probe.frames(markup)[0], [60, 60, 60, 60])
})

/**
 * Verifies round shapes and images count with what they show: an arc without
 * the rest of its circle, a turned image with its corners.
 */
test('arcs, circles, paths and images count with their visible extent', () => {
    const rows = {
        arc: {
            type: 'schematic_arc',
            schematic_arc_id: 'arc',
            center: { x: 100, y: 100 },
            radius: 40,
            start_angle_degrees: 180,
            end_angle_degrees: 0,
            direction: 'clockwise'
        },
        turnedBack: {
            type: 'schematic_arc',
            schematic_arc_id: 'turned_back',
            center: { x: 100, y: 100 },
            radius: 40,
            start_angle_degrees: 180,
            end_angle_degrees: 0,
            direction: 'counterclockwise'
        },
        threePoints: {
            type: 'schematic_arc',
            schematic_arc_id: 'three_points',
            start: { x: 100, y: 60 },
            mid: { x: 140, y: 100 },
            end: { x: 100, y: 140 }
        },
        circle: {
            type: 'schematic_circle',
            schematic_circle_id: 'circle',
            center: { x: 100, y: 100 },
            radius: 25
        },
        path: {
            type: 'schematic_path',
            schematic_path_id: 'path',
            points: [
                { x: 90, y: 50 },
                { x: 130, y: 90 },
                { x: 70, y: 120 }
            ]
        },
        image: {
            type: 'schematic_image',
            schematic_image_id: 'image',
            asset_id: 'asset',
            center: { x: 100, y: 100 },
            size: { width: 80, height: 20 },
            rotation: 90
        }
    }
    const extents = {
        arc: [60, 60, 140, 100],
        turnedBack: [60, 100, 140, 140],
        threePoints: [100, 60, 140, 140],
        circle: [75, 75, 125, 125],
        path: [70, 50, 130, 120],
        image: [90, 60, 110, 140]
    }

    for (const [shape, row] of Object.entries(rows)) {
        const markup = SchematicComponentHighlightRenderer.inject(
            '<svg class="schematic-svg"></svg>',
            {
                schema: 'ecad-toolkit.document.v1',
                model: [
                    ...Rows.component('S1', [{ id: 'part', x: 100, y: 100 }]),
                    { ...row, schematic_component_id: 'part' }
                ]
            },
            'S1'
        )

        Probe.assertCovered(markup, 'S1', extents[shape])
        Probe.assertFramed(Probe.frames(markup)[0], extents[shape])
    }
})

/**
 * Verifies small symbols within a large one stay selectable in whatever order
 * the document lists them.
 */
test('a small symbol lies on top of a large one', () => {
    const large = [
        ...Rows.component('U1', [{ id: 'large', x: 60, y: 40 }]),
        Rows.rect('large', 60, 40, 200, 160)
    ]
    const small = [
        ...Rows.component('C1', [{ id: 'small', x: 120, y: 100 }]),
        Rows.line('small', [110, 98], [130, 98]),
        Rows.line('small', [110, 104], [130, 104])
    ]

    for (const rows of [
        [large, small],
        [small, large]
    ]) {
        const markup = SchematicViewRenderer.render(Rows.document(...rows))

        Probe.assertCovered(markup, 'C1', [110, 98, 130, 104])
        assert.equal(Probe.pick(markup, 100, 101), 'U1')
        assert.equal(Probe.pick(markup, 240, 180), 'U1')
    }
})

/**
 * Verifies the margin around a symbol serves clicks beside it, but never takes
 * a click on the drawing of its neighbor.
 */
test('the margin of a symbol does not cover its neighbors', () => {
    const symbols = ['R1', 'R2', 'R3'].map((name, index) => [
        ...Rows.component(name, [{ id: name, x: 100, y: 100 + index * 2 }]),
        Rows.line(name, [100, 100 + index * 2], [140, 100 + index * 2], 0.2)
    ])
    const markup = SchematicViewRenderer.render(Rows.document(...symbols))

    assert.equal(Probe.pick(markup, 120, 100), 'R1')
    assert.equal(Probe.pick(markup, 120, 102), 'R2')
    assert.equal(Probe.pick(markup, 120, 104), 'R3')
    assert.equal(Probe.pick(markup, 120, 97), 'R1')
    assert.equal(Probe.pick(markup, 120, 107), 'R3')
})

/**
 * Verifies wires stay selectable where they run through the area of a symbol.
 */
test('nets lie on top of every symbol', () => {
    const markup = SchematicViewRenderer.render(
        Rows.document(
            Rows.component('U1', [{ id: 'part', x: 60, y: 40 }]),
            Rows.rect('part', 60, 40, 200, 160),
            Rows.wire('LANE', [20, 100], [300, 100])
        )
    )

    Probe.assertCovered(markup, 'U1', [60, 40, 260, 200])
    assert.ok(
        markup.lastIndexOf('class="schematic-symbol-hit-target"') <
            markup.indexOf('class="schematic-net-hit-target"')
    )
})

/**
 * Verifies the fill of a selection frame lies between the body of the symbol
 * and the rest of its drawing, where it hides neither.
 */
test('a selection frame lies behind the lines of its symbol', () => {
    const markup = SchematicViewRenderer.render(
        Rows.document(
            Rows.component('U1', [{ id: 'part', x: 60, y: 40 }]),
            Rows.rect('part', 60, 40, 100, 80),
            {
                type: 'schematic_circle',
                schematic_circle_id: 'circle',
                schematic_component_id: 'part',
                center: { x: 70, y: 50 },
                radius: 4
            }
        ),
        'U1'
    )
    const body = markup.indexOf('class="schematic-shape schematic-shape--rect"')
    const frame = markup.indexOf('<g class="schematic-symbol-highlight"')
    const circle = markup.indexOf('<circle')

    assert.ok(body > 0 && body < frame && frame < circle)
    assert.equal(
        markup.slice(0, frame).endsWith('</rect>'),
        true,
        'Expected the frame behind the closed body rectangle.'
    )
})
