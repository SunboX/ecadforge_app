import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { CircuitJsonDocument } from 'circuitjson-toolkit'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { PINS } = FakePartDocuments

/**
 * Reads the numbers of a node such as `(start 1 2)`.
 * @param {Array} node Tree node.
 * @param {string} name Name of the inner node.
 * @returns {number[]}
 */
function values(node, name) {
    return SExpressionTree.child(node, name).slice(1)
}

/**
 * Reads the kind and the color of a fill.
 * @param {Array} shape Shape of a symbol.
 * @returns {Array}
 */
function fill(shape) {
    return SExpressionTree.child(shape, 'fill')
        .slice(1)
        .flatMap((entry) => entry.slice(1))
}

/**
 * Opens the board and the sheet of a fake project.
 * @param {string} [place] Placement of the symbol on the sheet.
 * @returns {Promise<object[]>}
 */
function openProject(place) {
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet([place ? { place } : {}])
    })
}

test('a KiCad part export keeps the pins and the drawing of the symbol', async () => {
    const result = await FakePartDocuments.export('kicad', await openProject())
    const library = result.tree('kicad/LAND.kicad_sym')
    const [symbol] = SExpressionTree.children(library, 'symbol')

    assert.equal(symbol[1], 'UNEVEN')
    assert.deepEqual(FakePartDocuments.pinsOf(library), [[...PINS]])
    const [body] = SExpressionTree.children(symbol, 'rectangle')
    assert.deepEqual(values(body, 'start'), [-5.08, -3.81])
    assert.deepEqual(values(body, 'end'), [5.08, 5.08])
    assert.deepEqual(fill(body), ['background'])
    const [circle] = SExpressionTree.children(symbol, 'circle')
    assert.deepEqual(values(circle, 'center'), [2.54, 2.54])
    assert.deepEqual(fill(circle), ['color', 40, 160, 60, 1])
    const [arc] = SExpressionTree.children(symbol, 'arc')
    assert.deepEqual(
        ['start', 'mid', 'end'].map((name) => values(arc, name)),
        [
            [1.27, 0],
            [2.54, 1.27],
            [3.81, 0]
        ]
    )
    const [triangle] = SExpressionTree.children(symbol, 'polyline')
    assert.deepEqual(fill(triangle), ['outline'])

    assert.equal(
        result.text('kicad/project/LAND.kicad_sym'),
        result.text('kicad/LAND.kicad_sym')
    )
    assert.equal(result.manifest.status.symbol, 'exported')
    assert.deepEqual(result.manifest.diagnostics, [])
})

test('the project of a KiCad part export places the symbol with its reference', async () => {
    const result = await FakePartDocuments.export('kicad', await openProject())
    const sheet = result.tree('kicad/project/LAND.kicad_sch')
    const [placed, ...others] = SExpressionTree.children(sheet, 'symbol')

    assert.deepEqual(others, [])
    assert.deepEqual(SExpressionTree.child(placed, 'lib_id'), [
        'lib_id',
        'LAND:UNEVEN'
    ])
    const fields = new Map(
        SExpressionTree.children(placed, 'property').map((field) => [
            field[1],
            field[2]
        ])
    )
    assert.equal(fields.get('Reference'), 'U1')
    assert.equal(fields.get('Value'), 'UNEVEN')
    assert.equal(fields.get('Footprint'), 'LAND:LAND')
})

test('a turned or mirrored symbol is exported as the sheet shows it', async () => {
    const places = {
        '(at 50.8 63.5 90)': (x, y, angle) => [-y, x, angle + 90],
        '(at 50.8 63.5 180)': (x, y, angle) => [-x, -y, angle + 180],
        '(at 50.8 63.5 0) (mirror y)': (x, y, angle) => [-x, y, 180 - angle],
        '(at 50.8 63.5 0) (mirror x)': (x, y, angle) => [x, -y, -angle]
    }

    for (const [place, move] of Object.entries(places)) {
        const result = await FakePartDocuments.export(
            'kicad',
            await openProject(place)
        )
        assert.deepEqual(
            FakePartDocuments.pinsOf(result.tree('kicad/LAND.kicad_sym')),
            [
                PINS.map(([number, name, x, y, angle, length]) => {
                    const [movedX, movedY, turned] = move(x, y, angle)
                    // Adding zero turns a negative zero into a plain one.
                    return [
                        number,
                        name,
                        movedX + 0,
                        movedY + 0,
                        (turned + 360) % 360,
                        length
                    ]
                })
            ],
            place
        )
    }
})

test('units on further sheets of the project belong to the exported symbol', async () => {
    const units = [
        { body: FakePartDocuments.BODY, pins: [['1', 'A', -7.62, 0, 0, 2.54]] },
        { body: FakePartDocuments.BODY, pins: [['2', 'B', 7.62, 0, 180, 2.54]] }
    ]
    const symbols = [FakePartDocuments.symbol({ units })]
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet([{ unit: 1 }], symbols),
        'made/second.kicad_sch': FakePartDocuments.sheet([{ unit: 2 }], symbols)
    })
    const result = await FakePartDocuments.export('kicad', documents)

    assert.deepEqual(
        FakePartDocuments.pinsOf(result.tree('kicad/LAND.kicad_sym')),
        units.map(({ pins }) => pins)
    )
    assert.equal(
        SExpressionTree.children(
            result.tree('kicad/project/LAND.kicad_sch'),
            'symbol'
        ).length,
        2
    )

    // Both units stand at the same place on their sheets.
    const joined = await FakePartDocuments.export('circuitjson', documents)
    const [first, second] = JSON.parse(
        joined.text('circuitjson/LAND.circuit.json')
    )
        .filter((row) => row.type === 'schematic_rect')
        .sort((left, right) => left.center.x - right.center.x)
    assert.ok(
        first.center.x + first.width / 2 < second.center.x - second.width / 2
    )
})

test('the symbol comes from the project that the board belongs to', async () => {
    const other = [
        {
            pins: [
                ['1', 'WRONG', -5.08, 0, 0, 2.54],
                ['2', 'PROJECT', 5.08, 0, 180, 2.54]
            ]
        }
    ]
    const documents = await FakePartDocuments.open({
        'first/part.kicad_pcb': FakePartDocuments.board(),
        'first/part.kicad_sch': FakePartDocuments.sheet(
            [{}],
            [FakePartDocuments.symbol({ units: other })]
        ),
        'second/part.kicad_pcb': FakePartDocuments.board(),
        'second/part.kicad_sch': FakePartDocuments.sheet()
    })
    const pinsOf = async (active) =>
        FakePartDocuments.pinsOf(
            (
                await FakePartDocuments.export('kicad', documents, { active })
            ).tree('kicad/LAND.kicad_sym')
        )

    assert.deepEqual(await pinsOf('first/part.kicad_pcb'), [other[0].pins])
    assert.deepEqual(await pinsOf('second/part.kicad_pcb'), [[...PINS]])
})

test('a copy of the sheet with other pin numbers adds no unit', async () => {
    const copied = PINS.map(([number, ...pin]) => ['X' + number, ...pin])
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet(),
        'made/older/part.kicad_sch': FakePartDocuments.sheet(
            [{}],
            [FakePartDocuments.symbol({ units: [{ pins: copied }] })]
        )
    })
    const result = await FakePartDocuments.export('kicad', documents)

    assert.deepEqual(
        FakePartDocuments.pinsOf(result.tree('kicad/LAND.kicad_sym')),
        [[...PINS]]
    )
    assert.deepEqual(result.manifest.diagnostics, [])
})

test('a part that no open sheet shows gets a box with spread pins and a warning', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board()
    })
    for (const format of ['kicad', 'altium']) {
        const { manifest } = await FakePartDocuments.export(format, documents)
        assert.equal(manifest.status.symbol, 'generated', format)
        assert.deepEqual(
            manifest.diagnostics.map(({ code }) => code),
            ['selected_part_symbol_generated'],
            format
        )
    }

    const result = await FakePartDocuments.export('kicad', documents)
    const [pins] = FakePartDocuments.pinsOf(result.tree('kicad/LAND.kicad_sym'))
    assert.deepEqual(
        pins.map(([number]) => number),
        ['1', '2', '4', 'A3']
    )
    assert.equal(new Set(pins.map(([, , x, y]) => x + '/' + y)).size, 4)

    const rows = await FakePartDocuments.export('circuitjson', documents)
    assert.equal(rows.manifest.status.symbol, 'missing')
    assert.deepEqual(
        rows.manifest.diagnostics.map(({ code }) => code),
        ['selected_part_symbol_unavailable']
    )
})

test('a part that no open board shows has no footprint in the export', async () => {
    const sheet = { 'made/part.kicad_sch': FakePartDocuments.sheet() }
    const board = { 'made/part.kicad_pcb': FakePartDocuments.board() }
    const status = async (files) => {
        const documents = await FakePartDocuments.open(files)
        const { manifest } = await FakePartDocuments.export('kicad', documents)
        return [
            manifest.status.footprint,
            manifest.diagnostics.map(({ code }) => code)
        ]
    }
    assert.deepEqual(await status({ ...board, ...sheet }), ['exported', []])
    assert.deepEqual(await status(sheet), [
        'missing',
        ['selected_part_missing_footprint']
    ])
})

test('a symbol without pins gets none from the pads of its footprint', async () => {
    const units = [{ body: FakePartDocuments.BODY, pins: [] }]
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet(
            [{}],
            [FakePartDocuments.symbol({ units })]
        )
    })
    const result = await FakePartDocuments.export('kicad', documents)
    const library = result.tree('kicad/LAND.kicad_sym')
    const [symbol] = SExpressionTree.children(library, 'symbol')
    const [body] = [
        symbol,
        ...SExpressionTree.children(symbol, 'symbol')
    ].flatMap((unit) => SExpressionTree.children(unit, 'rectangle'))

    assert.deepEqual(FakePartDocuments.pinsOf(library), [])
    assert.deepEqual(
        ['start', 'end'].map((corner) =>
            SExpressionTree.child(body, corner).slice(1)
        ),
        [
            [-5.08, -3.81],
            [5.08, 5.08]
        ]
    )
    assert.deepEqual(
        FakePartDocuments.padsOf(result.tree('kicad/LAND.kicad_mod')).map(
            ([number]) => number
        ),
        FakePartDocuments.PADS.map(([number]) => number).sort()
    )
})

test('the export names the pins of a symbol that have no pad', async () => {
    const pads = FakePartDocuments.PADS.filter(([number]) => number !== '4')
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({ pads })
        ]),
        'made/part.kicad_sch': FakePartDocuments.sheet()
    })
    const { manifest } = await FakePartDocuments.export('kicad', documents)

    assert.equal(manifest.status.symbol, 'exported')
    assert.deepEqual(
        manifest.diagnostics.map(({ code }) => code),
        ['selected_part_pins_without_pad']
    )
    assert.match(manifest.diagnostics[0].message, /pins of the symbol: 4\.$/)
})

test('the export tells when no pin has the number of a pad', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                pads: FakePartDocuments.PADS.map(([number, ...pad]) => [
                    'X' + number,
                    ...pad
                ])
            })
        ]),
        'made/part.kicad_sch': FakePartDocuments.sheet()
    })
    const { manifest } = await FakePartDocuments.export('kicad', documents)

    assert.deepEqual(
        manifest.diagnostics.map(({ code }) => code),
        ['selected_part_pins_without_pad']
    )
    assert.match(manifest.diagnostics[0].message, /are not connected\.$/)
})

test('the export names pins without a number and shortens long lists', async () => {
    const pins = Array.from({ length: 25 }, (_, index) => [
        '',
        'PIN_' + (index + 1),
        -7.62,
        2.54 * index,
        0,
        2.54
    ])
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet(
            [{}],
            [FakePartDocuments.symbol({ units: [{ pins }] })]
        )
    })
    const { manifest } = await FakePartDocuments.export('kicad', documents)

    assert.deepEqual(
        manifest.diagnostics.map(({ code }) => code),
        ['selected_part_pins_without_number', 'selected_part_pins_without_pad']
    )
    assert.match(
        manifest.diagnostics[0].message,
        /: PIN_1, .*PIN_20, and 5 more\.$/
    )
})

test('an Altium part export has the pins of the KiCad export', async () => {
    const result = await FakePartDocuments.export('altium', await openProject())
    const symbol = AltiumLibraryProbe.symbol(result.bytes('altium/LAND.SchLib'))
    const pins = symbol.pins
        // Altium places a pin at the body, in steps of 10 mil.
        .map(({ number, name, x, y, length }) => [number, name, x, y, length])
        .sort((left, right) => (left[0] < right[0] ? -1 : 1))

    assert.equal(symbol.records[0].LibReference, 'UNEVEN')
    assert.deepEqual(
        pins,
        PINS.map(([number, name, x, y, angle, length]) => {
            const radians = (angle * Math.PI) / 180
            const steps = (value) => Math.round(value / 0.254)
            return [
                number,
                name,
                steps(x + Math.cos(radians) * length),
                steps(y + Math.sin(radians) * length),
                steps(length)
            ]
        })
    )
    assert.deepEqual(result.manifest.diagnostics, [])
})

test('the CircuitJSON archive joins symbol and footprint of one part', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint(),
            FakePartDocuments.footprint({ reference: 'U2', x: 90 })
        ]),
        'made/part.kicad_sch': FakePartDocuments.sheet([
            {},
            { reference: 'U2', place: '(at 101.6 63.5 0)' }
        ])
    })
    const result = await FakePartDocuments.export('circuitjson', documents)
    const rows = JSON.parse(result.text('circuitjson/LAND.circuit.json'))
    const count = (type) => rows.filter((row) => row.type === type).length

    assert.deepEqual(CircuitJsonDocument.validateModel(rows), [])
    assert.equal(count('source_component'), 1)
    assert.equal(count('schematic_component'), 1)
    assert.equal(count('schematic_port'), PINS.length)
    assert.equal(count('pcb_smtpad'), FakePartDocuments.PADS.length)
    assert.equal(rows.find((row) => row.type === 'source_component').name, 'U1')
    // Symbol and footprint name the same pins.
    const pins = (type) =>
        rows
            .filter((row) => row.type === type)
            .map((row) => row.source_port_id)
            .sort()
    assert.deepEqual(pins('pcb_port'), pins('schematic_port'))
    assert.equal(count('source_port'), PINS.length)
})

test('an Altium part export keeps the fills and colors of the symbol', async () => {
    const line = '(stroke (width 0.254) (type default))'
    const red = '(stroke (width 0.254) (type default) (color 200 30 30 1))'
    const triangle = (stroke, fill) =>
        `(polyline (pts (xy 0 0) (xy 2.54 0) (xy 2.54 2.54)) ${stroke}
            (fill ${fill}))`
    const body = [
        triangle(line, '(type background)'),
        triangle(line, '(type outline)'),
        triangle(red, '(type outline)'),
        triangle(line, '(type color) (color 40 160 60 1)'),
        // Half of the light of this one comes from the sheet.
        triangle(line, '(type color) (color 1 101 201 0.5)'),
        triangle(line, '(type none)'),
        `(circle (center 0 0) (radius 1.27) ${line} (fill (type background)))`,
        `(circle (center 0 0) (radius 2.54) ${line} (fill (type none)))`,
        `(rectangle (start 0 0) (end 2.54 2.54) ${line} (fill (type none)))`,
        `(arc (start 0 0) (mid 1 1) (end 2 0) ${line} (fill (type none)))`,
        '(text "NOTE" (at 0 0 0) (effects (font (size 1.27 1.27))))',
        `(rectangle (start 0 0) (end 5.08 2.54) ${red}
            (fill (type color) (color 40 160 60 1)))`
    ].join(' ')
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(),
        'made/part.kicad_sch': FakePartDocuments.sheet(
            [{}],
            [FakePartDocuments.symbol({ units: [{ body, pins: PINS }] })]
        )
    })
    const result = await FakePartDocuments.export('altium', documents)
    const { records } = AltiumLibraryProbe.symbol(
        result.bytes('altium/LAND.SchLib')
    )
    const looks = (kind) =>
        records
            .filter(({ RECORD }) => RECORD === kind)
            .map(({ Color, AreaColor, IsSolid }) =>
                [Color, AreaColor]
                    .map((value) => Number(value).toString(16))
                    .concat(IsSolid ?? 'F')
                    .join(' ')
            )

    // Altium Designer counts colors as blue, green, and red. Lines without a
    // color of their own are dark red as in KiCad, areas get the usual yellow.
    assert.deepEqual(looks('7').sort(), [
        '1e1ec8 1e1ec8 T',
        '80 3ca028 T',
        '80 80 T',
        '80 b0ffff T',
        '80 e4b280 T'
    ])
    assert.deepEqual(looks('8').sort(), ['80 b0ffff F', '80 b0ffff T'])
    assert.deepEqual(looks('14').sort(), ['1e1ec8 3ca028 T', '80 b0ffff F'])
    // The empty triangle consists of lines.
    const colors = (kind) => looks(kind).map((look) => look.split(' ')[0])
    assert.deepEqual(colors('13'), ['80', '80'])
    assert.deepEqual(colors('12'), ['80'])
    assert.deepEqual(colors('4'), ['80'])
})
