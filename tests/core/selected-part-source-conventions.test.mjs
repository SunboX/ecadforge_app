import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'

/** Pads of a fake footprint as a library holds them, with `y` counting up. */
const LIBRARY_PADS = [
    { number: '1', x: -2, y: 0.5, width: 1, height: 0.5 },
    { number: '2', x: 1.5, y: -0.6, width: 1.6, height: 0.8 }
]

/**
 * Builds the board rows of a fake part.
 * @param {{ software: string, placement: object, place: (pad: object) => object, padLayer?: string }} options Generator of the rows, placement of the part, and how its pads are placed.
 * @returns {object[]}
 */
function boardRows({ software, placement, place, padLayer = 'top' }) {
    return [
        {
            type: 'source_project_metadata',
            name: 'made',
            software_used_string: software
        },
        {
            type: 'source_component',
            source_component_id: 'source_u1',
            name: 'U1',
            ftype: 'simple_chip',
            footprint: 'LAND'
        },
        {
            type: 'pcb_component',
            pcb_component_id: 'pcb_u1',
            source_component_id: 'source_u1',
            center: { x: 40, y: 30 },
            width: 5,
            height: 3,
            ...placement
        },
        ...LIBRARY_PADS.flatMap((pad) => {
            const placed = place(pad)
            return [
                {
                    type: 'source_port',
                    source_port_id: 'source_port_' + pad.number,
                    source_component_id: 'source_u1',
                    name: 'pin' + pad.number,
                    pin_number: Number(pad.number)
                },
                {
                    type: 'pcb_port',
                    pcb_port_id: 'pcb_port_' + pad.number,
                    source_port_id: 'source_port_' + pad.number,
                    pcb_component_id: 'pcb_u1',
                    x: placed.x,
                    y: placed.y,
                    layers: [padLayer]
                },
                {
                    type: 'pcb_smtpad',
                    pcb_smtpad_id: 'pcb_smtpad_' + pad.number,
                    pcb_component_id: 'pcb_u1',
                    pcb_port_id: 'pcb_port_' + pad.number,
                    layer: padLayer,
                    shape: 'rect',
                    ...placed
                }
            ]
        })
    ]
}

/**
 * Turns a place around the middle of the part.
 * @param {{ x: number, y: number }} place Place in the footprint, `y` up.
 * @param {number} degrees Angle, counter-clockwise.
 * @returns {{ x: number, y: number }}
 */
function turned({ x, y }, degrees) {
    const radians = (degrees * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/**
 * Exports the part of a fake board and returns its pads in the exported
 * KiCad footprint, which counts `y` down.
 * @param {object[]} rows Board rows.
 * @returns {Promise<{ pads: Array[], layers: string[], result: object }>}
 */
async function exportBoard(rows) {
    const documents = await FakePartDocuments.open({
        'made/part.json': JSON.stringify(rows)
    })
    const result = await FakePartDocuments.export('kicad', documents)
    const footprint = result.tree('kicad/LAND.kicad_mod')
    return {
        result,
        pads: FakePartDocuments.padsOf(footprint).map((pad) =>
            pad.map((value) =>
                typeof value === 'number' ? Number(value.toFixed(3)) + 0 : value
            )
        ),
        layers: [
            ...new Set(
                SExpressionTree.children(footprint, 'pad').flatMap((pad) =>
                    SExpressionTree.child(pad, 'layers').slice(1)
                )
            )
        ].sort()
    }
}

/** Pads of the footprint in a KiCad file. */
const KICAD_PADS = LIBRARY_PADS.map(({ number, x, y, width, height }) => [
    number,
    x,
    -y,
    0,
    width,
    height
])

test('footprints of tscircuit boards count y up and turn counter-clockwise', async () => {
    const software = '@tscircuit/core@0.0.1'
    for (const rotation of [0, 90, 30]) {
        const { pads } = await exportBoard(
            boardRows({
                software,
                placement: { rotation, layer: 'top' },
                place: ({ x, y, width, height }) => {
                    const place = turned({ x, y }, rotation)
                    return {
                        x: 40 + place.x,
                        y: 30 + place.y,
                        // A quarter turn is stated by swapped sizes.
                        ...(rotation === 90
                            ? { width: height, height: width }
                            : { width, height }),
                        ...(rotation === 30
                            ? { shape: 'rotated_rect', ccw_rotation: 30 }
                            : {})
                    }
                }
            })
        )
        assert.deepEqual(pads, KICAD_PADS, String(rotation))
    }
})

test('footprints of Altium boards count y down and turn clockwise', async () => {
    const software = 'Altium Designer'
    for (const rotation of [0, 90, 30]) {
        for (const layer of ['top', 'bottom']) {
            const { pads, layers } = await exportBoard(
                boardRows({
                    software,
                    placement: { rotation, layer },
                    place: ({ x, y, width, height }) => {
                        // Altium mirrors a part on the bottom side left to right.
                        const seen = { x: layer === 'bottom' ? -x : x, y }
                        const place = turned(seen, -rotation)
                        return {
                            x: 40 + place.x,
                            y: 30 - place.y,
                            width,
                            height,
                            ...(rotation
                                ? {
                                      shape: 'rotated_rect',
                                      ccw_rotation: rotation
                                  }
                                : {})
                        }
                    }
                })
            )
            const name = rotation + ' ' + layer
            assert.deepEqual(pads, KICAD_PADS, name)
            // The rows of Altium boards name the top side for every pad.
            assert.deepEqual(layers, ['F.Cu', 'F.Mask', 'F.Paste'], name)
        }
    }
})

/**
 * Builds a fake Altium board whose pads are counted from its first part on.
 * @param {number} partCount Number of parts with two pads each.
 * @returns {object[]}
 */
function countedBoard(partCount) {
    const own = (row, part) =>
        Object.fromEntries(
            Object.entries(row).map(([field, value]) => [
                field,
                field.endsWith('_id') ? value + '_' + part : value
            ])
        )
    return Array.from({ length: partCount }, (_, index) =>
        boardRows({
            software: 'Altium Designer',
            placement: { rotation: 0, layer: 'top' },
            place: ({ x, y, width, height }) => ({
                x: 40 + x,
                y: 30 - y,
                width,
                height
            })
        })
            .filter((row) => !index || row.type !== 'source_project_metadata')
            .map((row) => {
                const number = Number(/\d+$/u.exec(row.pcb_port_id)?.[0])
                const count = String(index * LIBRARY_PADS.length + number)
                const counted = own(row, index + 1)
                if (row.type === 'source_component') {
                    counted.name = 'U' + (index + 1)
                }
                if (row.type === 'source_port') {
                    const pin = index * LIBRARY_PADS.length + row.pin_number
                    counted.name = String(pin)
                    counted.port_hints = [String(pin)]
                    counted.pin_number = pin
                }
                if (row.type === 'pcb_smtpad') counted.port_hints = [count]
                return counted
            })
    ).flat()
}

test('pads that a board only counts do not pass for pins of the symbol', async () => {
    const sheet = await openAltiumSheet()
    const open = async (rows) => [
        ...(await FakePartDocuments.open({
            'made/part.json': JSON.stringify(rows)
        })),
        ...sheet
    ]
    const counted = await open(countedBoard(2))
    for (const format of ['kicad', 'altium', 'circuitjson']) {
        const { manifest } = await FakePartDocuments.export(format, counted)
        assert.deepEqual(
            manifest.diagnostics.map(({ code }) => code),
            ['selected_part_pads_without_number'],
            format
        )
    }

    const numbers = async (documents) => {
        const result = await FakePartDocuments.export('kicad', documents)
        const path = (ending) =>
            result.paths.find((entry) =>
                new RegExp('^kicad/[^/]+\\' + ending + '$', 'u').test(entry)
            )
        const [pins] = FakePartDocuments.pinsOf(result.tree(path('.kicad_sym')))
        const pads = FakePartDocuments.padsOf(result.tree(path('.kicad_mod')))
        return [pins, pads].map((list) => list.map(([number]) => number))
    }
    assert.deepEqual(await numbers(counted), [
        ['1', '2'],
        ['?1', '?2']
    ])
    // With one part alone the count can be the numbers of its pins.
    assert.deepEqual(await numbers(await open(countedBoard(1))), [
        ['1', '2'],
        ['1', '2']
    ])
})

test('a board that states no pads is reported', async () => {
    const board = await FakePartDocuments.open({
        'made/part.json': JSON.stringify(
            countedBoard(2).filter((row) => !/_port$|_smtpad$/u.test(row.type))
        )
    })
    const sheet = await openAltiumSheet()
    const diagnostics = async (documents) =>
        (await FakePartDocuments.export('kicad', documents)).manifest
            .diagnostics

    assert.deepEqual(
        (await diagnostics([...board, ...sheet])).map(({ code }) => code),
        ['selected_part_pads_unavailable']
    )
    const [pads, symbol] = await diagnostics(board)
    assert.equal(pads.code, 'selected_part_pads_unavailable')
    assert.equal(
        symbol.message,
        'No open schematic shows U1, so its symbol is an empty box.'
    )
})

test('an Altium footprint shows the bodies that the export put together', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.json': JSON.stringify(
            boardRows({
                software: 'Altium Designer',
                placement: { rotation: 270, layer: 'top' },
                place: ({ x, y, width, height }) => ({
                    x: 40 + x,
                    y: 30 - y,
                    width,
                    height
                })
            })
        )
    })
    const placement = {
        designator: 'U1',
        mountSide: 'top',
        positionMil: { x: 100, y: 200, z: 20 }
    }
    const result = await FakePartDocuments.export('kicad', documents, {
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
        options: {
            sceneDescription: {
                components: [{ designator: 'U1', pattern: 'LAND' }],
                staticBodyPlacements: [],
                externalPlacements: ['first.step', 'second.step'].map(
                    (name) => ({
                        ...placement,
                        externalModel: {
                            origin: 'embedded',
                            name,
                            format: 'step',
                            payloadText: 'ISO-10303-21;'
                        }
                    })
                )
            }
        }
    })
    const [model, ...others] = SExpressionTree.children(
        result.tree('kicad/LAND.kicad_mod'),
        'model'
    )

    assert.deepEqual(others, [])
    assert.equal(model[1], '../models/LAND-stitched.step')
    const field = (name) =>
        SExpressionTree.child(SExpressionTree.child(model, name), 'xyz').slice(
            1
        )
    assert.deepEqual(field('offset'), [0, 0, 0])
    assert.deepEqual(field('rotate'), [-90, 0, 90])
})

test('symbols of tscircuit sheets stand upright and in a readable size', async () => {
    const ports = [
        // Number, name, wire end, and side as tscircuit states them, `y` up.
        ['1', 'IN', { x: 3.1, y: 3.2 }, 'left'],
        ['2', 'OUT', { x: 4.9, y: 3 }, 'right'],
        ['3', 'VCC', { x: 4.2, y: 3.8 }, 'top']
    ]
    const facing = { left: 'left', right: 'right', top: 'up' }
    const rows = [
        {
            type: 'source_project_metadata',
            name: 'made',
            software_used_string: '@tscircuit/core@0.0.1'
        },
        {
            type: 'source_component',
            source_component_id: 'source_u1',
            name: 'U1',
            ftype: 'simple_chip'
        },
        {
            type: 'schematic_component',
            schematic_component_id: 'schematic_u1',
            source_component_id: 'source_u1',
            center: { x: 4, y: 3 },
            size: { width: 1, height: 0.8 },
            is_box_with_pins: true
        },
        ...ports.flatMap(([number, name, center, side]) => [
            {
                type: 'source_port',
                source_port_id: 'source_port_' + number,
                source_component_id: 'source_u1',
                name,
                pin_number: Number(number)
            },
            {
                type: 'schematic_port',
                schematic_port_id: 'schematic_port_' + number,
                schematic_component_id: 'schematic_u1',
                source_port_id: 'source_port_' + number,
                center,
                side_of_component: side,
                facing_direction: facing[side],
                distance_from_component_edge: 0.4
            }
        ])
    ]
    const documents = await FakePartDocuments.open({
        'made/part.json': JSON.stringify(rows)
    })
    const result = await FakePartDocuments.export('kicad', documents)
    const path = result.paths.find((entry) =>
        /^kicad\/[^/]+\.kicad_sym$/u.test(entry)
    )

    // 15 millimeters for each unit, and the pin at the top stays at the top.
    assert.deepEqual(FakePartDocuments.pinsOf(result.tree(path)), [
        [
            ['1', 'IN', -13.5, 3, 0, 6],
            ['2', 'OUT', 13.5, 0, 180, 6],
            ['3', 'VCC', 3, 12, 270, 6]
        ]
    ])
})

/**
 * Opens a fake native Altium sheet with one part. Its origin is at 200/100.
 * @param {string[]} [more] Further records of the part.
 * @returns {Promise<object[]>}
 */
async function openAltiumSheet(more = []) {
    const pin = (number, name, x, y, conglomerate, length) =>
        `|RECORD=2|OwnerIndex=1|OwnerPartId=1|PinConglomerate=${conglomerate}` +
        `|PinLength=${length}|Location.X=${x}|Location.Y=${y}` +
        `|Name=${name}|Designator=${number}`
    return FakePartDocuments.open({
        'made/part.SchDoc': new Uint8Array(
            createNativeSchematicBuffer([
                ...createNativeSheetRecords(400, 300),
                '|RECORD=1|LibReference=BOX|DesignItemId=BOX|PartCount=2' +
                    '|DisplayModeCount=1|OwnerPartId=-1|CurrentPartId=1' +
                    '|Location.X=200|Location.Y=100|UniqueID=MADE0001',
                pin(1, 'IN', 180, 110, 58, 20),
                pin(2, 'OUT', 230, 90, 56, 30),
                '|RECORD=14|OwnerIndex=1|OwnerPartId=1|Location.X=180' +
                    '|Location.Y=80|Corner.X=230|Corner.Y=120|LineWidth=1' +
                    '|Color=128|AreaColor=11599871|IsSolid=T',
                '|RECORD=34|OwnerIndex=1|IndexInSheet=-1|OwnerPartId=-1' +
                    '|Location.X=180|Location.Y=125|FontID=1' +
                    '|Text=U1|Name=Designator',
                ...more
            ])
        )
    })
}

test('symbols of Altium sheets come back in millimeters', async () => {
    const documents = await openAltiumSheet()
    const result = await FakePartDocuments.export('kicad', documents)
    const path = result.paths.find((entry) =>
        /^kicad\/[^/]+\.kicad_sym$/u.test(entry)
    )
    const library = result.tree(path)
    const [symbol] = SExpressionTree.children(library, 'symbol')
    const [body] = SExpressionTree.children(symbol, 'rectangle')
    const steps = (value) => Number((value * 0.254).toFixed(4)) + 0

    // Steps of 10 mil around the origin of the symbol at 200/100.
    assert.deepEqual(FakePartDocuments.pinsOf(library), [
        [
            ['1', 'IN', steps(-40), steps(10), 0, steps(20)],
            ['2', 'OUT', steps(60), steps(-10), 180, steps(30)]
        ]
    ])
    assert.deepEqual(SExpressionTree.child(body, 'start').slice(1), [
        steps(-20),
        steps(-20)
    ])
    assert.deepEqual(SExpressionTree.child(body, 'end').slice(1), [
        steps(30),
        steps(20)
    ])
})

test('a picture in a symbol stays behind with a warning', async () => {
    const plain = await openAltiumSheet()
    const documents = await openAltiumSheet([
        '|RECORD=30|OwnerIndex=1|OwnerPartId=1|Location.X=190|Location.Y=90' +
            '|Corner.X=210|Corner.Y=110|KeepAspect=T|FileName=picture.png'
    ])
    const code = 'selected_part_symbol_picture_unavailable'
    for (const format of ['kicad', 'altium', 'circuitjson']) {
        const codes = async (source) =>
            (
                await FakePartDocuments.export(format, source)
            ).manifest.diagnostics.map((entry) => entry.code)
        assert.ok((await codes(documents)).includes(code), format)
        assert.ok(!(await codes(plain)).includes(code), format)
    }

    const symbols = async (source) => {
        const result = await FakePartDocuments.export('kicad', source)
        return result.text(
            result.paths.find((entry) =>
                /^kicad\/[^/]+\.kicad_sym$/u.test(entry)
            )
        )
    }
    assert.equal(await symbols(documents), await symbols(plain))
})
