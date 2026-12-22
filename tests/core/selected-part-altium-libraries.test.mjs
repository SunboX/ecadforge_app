import assert from 'node:assert/strict'
import test from 'node:test'
import { SelectedPartAltiumTextAnchor } from '../../src/core/SelectedPartAltiumTextAnchor.mjs'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

/** Pads with an angle of their own, as the board states them. */
const PADS = [
    {
        number: '1',
        angle: 0,
        shape: 'smd roundrect',
        size: '1.2 0.6',
        more: '(roundrect_rratio 0.25)',
        layers: '"F.Cu" "F.Mask"'
    },
    {
        number: '2',
        angle: 0,
        shape: 'thru_hole oval',
        size: '1.8 1',
        more: '(drill oval 1.2 0.5)',
        layers: '"*.Cu" "*.Mask"'
    },
    {
        number: '3',
        angle: 0,
        shape: 'thru_hole oval',
        size: '1 1.8',
        more: '(drill oval 0.5 1.2)',
        layers: '"*.Cu" "*.Mask"'
    },
    {
        number: '4',
        angle: 30,
        shape: 'thru_hole oval',
        size: '1.8 1',
        more: '(drill oval 1.2 0.5)',
        layers: '"*.Cu" "*.Mask"'
    }
]

/**
 * Exports a part with uneven pads and texts.
 * @param {number} angle Angle of the part on its board.
 * @returns {Promise<{ footprint: object, symbol: object }>}
 */
async function exportPart(angle) {
    const pads = PADS.map(
        ({ number, angle: own, shape, size, more, layers }, index) =>
            `(pad "${number}" ${shape} (at ${index * 3 - 4} 1 ${(own + angle) % 360})
                (size ${size}) ${more} (layers ${layers}))`
    )
    // The fake footprint brings its reference, its value, and a hole.
    const note = `(fp_text user "NOTE" (at 0 5 ${angle}) (layer "F.SilkS")
            (effects (font (size 1 1) (thickness 0.15))))`
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                angle,
                pads: [],
                more: pads.join(' ') + note
            })
        ]),
        'made/part.kicad_sch': FakePartDocuments.sheet()
    })
    const result = await FakePartDocuments.export('altium', documents)
    return {
        footprint: AltiumLibraryProbe.footprint(
            result.bytes('altium/LAND.PcbLib')
        ),
        symbol: AltiumLibraryProbe.symbol(result.bytes('altium/LAND.SchLib'))
    }
}

test('Altium libraries keep slots and rounded corners at every angle', async () => {
    for (const angle of [0, 90, 210]) {
        const { footprint } = await exportPart(angle)
        const pads = new Map(footprint.pads.map((pad) => [pad.number, pad]))
        const name = 'part at ' + angle

        for (const { number } of PADS) assert.ok(pads.has(number), name)
        assert.equal(pads.get('1').holeLength, 0, name)
        // A quarter of the shorter side is half of the way to its middle.
        assert.equal(pads.get('1').corner, 50, name)
        for (const [number, along] of [
            ['2', 0],
            ['3', 90],
            ['4', 30]
        ]) {
            const pad = pads.get(number)
            assert.ok(Math.abs(pad.holeLength - 1.2 / 0.0254) < 0.001, name)
            // Altium Designer turns a slot by the angles of both.
            const slot = (pad.rotation + pad.holeRotation) % 180
            assert.ok(Math.abs(slot - along) < 0.001, name + ', pad ' + number)
        }
    }
})

test('Altium libraries leave designator and value to the placed part', async () => {
    const { footprint, symbol } = await exportPart(0)
    const texts = (kind) =>
        symbol.records.filter(({ RECORD }) => RECORD === kind)

    assert.deepEqual(footprint.texts.map(({ text }) => text).sort(), [
        '.Comment',
        'NOTE'
    ])
    assert.equal(texts('34').length, 1)
    assert.equal(texts('34')[0].Text, 'U?')
    assert.ok(texts('4').every(({ Text }) => !['U1', 'UNEVEN'].includes(Text)))
    // The text is centered on its place, 5 mm below the part. KiCad centers the
    // whole line, so its feet are less than half a letter below the place.
    const note = footprint.texts.find(({ text }) => text === 'NOTE')
    assert.ok(note.x < 0)
    assert.ok(Math.abs(note.y + 5.456 / 0.0254) < 0.1)
})

test('alignments of texts name a point between their corners', () => {
    assert.deepEqual(
        ['bottom_left', 'center', 'top_right', 'center_left', undefined].map(
            (name) => SelectedPartAltiumTextAnchor.of(name)
        ),
        [
            { x: 0, y: 0 },
            { x: 0.5, y: 0.5 },
            { x: 1, y: 1 },
            { x: 0, y: 0.5 },
            { x: 0.5, y: 0.5 }
        ]
    )
})

test('Altium libraries place 3D models as the KiCad footprint does', async () => {
    const models = [
        ['first.step', [1, 2, 0.5], [10, 20, 30]],
        ['second.step', [-1.5, 0.4, 0], [-90, 0, 90]],
        ['first.step', [3, 0, 0], [0, 0, 0]]
    ]
    const more = models
        .map(
            ([file, offset, rotate]) =>
                `(model "\${KIPRJMOD}/${file}" (offset (xyz ${offset.join(' ')}))
                    (scale (xyz 1 1 1)) (rotate (xyz ${rotate.join(' ')})))`
        )
        .join(' ')
    const sessionAssets = ['first.step', 'second.step'].map((name) => ({
        name,
        relativePath: 'made/' + name,
        format: 'step',
        file: new Blob([name])
    }))
    for (const [angle, isBottom] of [
        [0, false],
        [90, false],
        [210, true]
    ]) {
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([
                FakePartDocuments.footprint({ angle, isBottom, more })
            ]),
            'made/part.kicad_sch': FakePartDocuments.sheet()
        })
        const result = await FakePartDocuments.export('altium', documents, {
            options: { sessionAssets }
        })
        const { bodies } = AltiumLibraryProbe.footprint(
            result.bytes('altium/LAND.PcbLib')
        )
        const read = bodies.map((body) => [
            body['MODEL.NAME'],
            ['2D.X', '2D.Y', '3D.DZ'].map((key) =>
                Number((parseFloat(body['MODEL.' + key]) * 0.0254).toFixed(3))
            ),
            ['X', 'Y', 'Z'].map((axis) => Number(body['MODEL.3D.ROT' + axis]))
        ])

        assert.equal(read.length, models.length)
        assert.deepEqual(
            read.map(([, ...place]) => place),
            // Altium Designer counts the angles the other way.
            models.map(([, offset, rotate]) => [
                offset,
                rotate.map((value) => (360 - value) % 360)
            ]),
            'part at ' + angle
        )
        // Both bodies of one file name the same embedded file.
        assert.equal(bodies[0].MODELID, bodies[2].MODELID)
        assert.notEqual(bodies[0].MODELID, bodies[1].MODELID)
    }
})

test('Altium symbols show no pin name that repeats the number', async () => {
    const symbol = FakePartDocuments.symbol({
        units: [
            {
                pins: [
                    ['1', '~', -7.62, 2.54, 0, 2.54],
                    ['2', '2', -7.62, 0, 0, 2.54],
                    ['3', 'OUT', 7.62, 0, 180, 2.54]
                ]
            }
        ]
    })
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint()
        ]),
        'made/part.kicad_sch': FakePartDocuments.sheet([{}], [symbol])
    })
    const result = await FakePartDocuments.export('altium', documents)
    const { pins } = AltiumLibraryProbe.symbol(
        result.bytes('altium/LAND.SchLib')
    )

    assert.deepEqual(pins.map(({ number, name }) => [number, name]).sort(), [
        ['1', ''],
        ['2', ''],
        ['3', 'OUT']
    ])
})
