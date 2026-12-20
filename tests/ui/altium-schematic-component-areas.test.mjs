import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'
import { SchematicAreaProbe as Probe } from '../helpers/SchematicAreaProbe.mjs'

const SHEET_HEIGHT = 600

/**
 * Lists the records of one placed part.
 * @param {number} owner Object number of the part record.
 * @param {string} designator Neutral designator.
 * @param {number[]} origin Origin of the symbol.
 * @param {string[]} drawing Records that draw the symbol, without their owner.
 * @param {{ part?: number, parts?: number, turn?: number, label?: number[] }} [placement]
 * Shown part of the component, the number of its parts, the quarter turns of
 * the symbol and the place of its designator.
 * @returns {string[]}
 */
function createPartRecords(
    owner,
    designator,
    [x, y],
    drawing,
    { part = 1, parts = 1, turn = 0, label = [x, y + 60] } = {}
) {
    const owned = `|OwnerIndex=${owner}|OwnerPartId=${part}`

    return [
        // Native files count one part more than the component has.
        `|RECORD=1|LibReference=${designator}|DesignItemId=${designator}` +
            `|PartCount=${parts + 1}|DisplayModeCount=1|OwnerPartId=-1` +
            `|CurrentPartId=${part}|Orientation=${turn}` +
            `|Location.X=${x}|Location.Y=${y}|UniqueID=UID${owner}`,
        ...drawing.map((record) => record.replace('|OWNED', owned)),
        `|RECORD=34|OwnerIndex=${owner}|IndexInSheet=-1|OwnerPartId=-1` +
            `|Location.X=${label[0]}|Location.Y=${label[1]}|FontID=1` +
            `|Text=${designator}|Name=Designator`
    ]
}

/**
 * Creates one rectangle record.
 * @param {number[]} corner Lower left corner.
 * @param {number[]} opposite Upper right corner.
 * @returns {string}
 */
function createRectangleRecord([x1, y1], [x2, y2]) {
    return (
        `|RECORD=14|OWNED|Location.X=${x1}|Location.Y=${y1}` +
        `|Corner.X=${x2}|Corner.Y=${y2}|LineWidth=1|IsSolid=T|AreaColor=11599871`
    )
}

/**
 * Creates one polyline record.
 * @param {number[][]} points Corner points.
 * @returns {string}
 */
function createPolylineRecord(points) {
    return (
        `|RECORD=6|OWNED|LineWidth=1|LocationCount=${points.length}` +
        points
            .map(([x, y], index) => `|X${index + 1}=${x}|Y${index + 1}=${y}`)
            .join('')
    )
}

/**
 * Creates one pin record.
 * @param {number} number Pin number.
 * @param {number[]} point End of the pin at the symbol.
 * @param {number} turn Quarter turns against the pointing to the right.
 * @returns {string}
 */
function createPinRecord(number, [x, y], turn) {
    return (
        `|RECORD=2|OWNED|PinConglomerate=${56 + turn}|PinLength=20` +
        `|Location.X=${x}|Location.Y=${y}|Name=P${number}|Designator=${number}`
    )
}

/**
 * Draws a sheet with the given parts and records.
 * @param {((owner: number) => string[])[]} builders Record builders that get the
 * object number of their first record.
 * @param {string} selectedKey Selected component key.
 * @returns {Promise<string>} Rendered schematic markup.
 */
async function drawSheet(builders, selectedKey) {
    const records = createNativeSheetRecords(900, SHEET_HEIGHT)
    for (const build of builders) {
        // The stream header is no object, so object numbers start behind it.
        records.push(...build(records.length - 1))
    }
    const { documents } = await EcadParserService.parseEntries([
        { name: 'areas.SchDoc', buffer: createNativeSchematicBuffer(records) }
    ])

    return SchematicViewRenderer.render(documents[0], selectedKey)
}

/**
 * Converts an extent in native coordinates, whose y axis runs up, to the sheet
 * as it is drawn.
 * @param {number[]} extent Left, lower, right and upper edge.
 * @returns {number[]} Left, upper, right and lower edge.
 */
function drawn([left, lower, right, upper]) {
    return [left, SHEET_HEIGHT - upper, right, SHEET_HEIGHT - lower]
}

/**
 * Verifies the drawing of native symbols is covered and framed: one with a
 * rectangle and its origin in a corner, one of lines only, and one that is
 * turned.
 */
test('native symbols are covered where they are drawn', async () => {
    const symbols = {
        U1: {
            extent: [100, 400, 200, 500],
            build: (owner) =>
                createPartRecords(
                    owner,
                    'U1',
                    [100, 500],
                    [
                        createRectangleRecord([100, 400], [200, 500]),
                        createPinRecord(1, [100, 480], 2),
                        createPinRecord(2, [200, 450], 0)
                    ]
                )
        },
        R1: {
            extent: [330, 440, 370, 460],
            build: (owner) =>
                createPartRecords(
                    owner,
                    'R1',
                    [330, 450],
                    [
                        createPolylineRecord([
                            [330, 450],
                            [340, 460],
                            [360, 440],
                            [370, 450]
                        ]),
                        createPinRecord(1, [330, 450], 2),
                        createPinRecord(2, [370, 450], 0)
                    ]
                )
        },
        R2: {
            extent: [470, 420, 490, 460],
            build: (owner) =>
                createPartRecords(
                    owner,
                    'R2',
                    [480, 420],
                    [
                        createPolylineRecord([
                            [480, 420],
                            [470, 430],
                            [490, 450],
                            [480, 460]
                        ]),
                        createPinRecord(1, [480, 420], 3),
                        createPinRecord(2, [480, 460], 1)
                    ],
                    { turn: 1 }
                )
        }
    }

    for (const [key, { extent }] of Object.entries(symbols)) {
        const markup = await drawSheet(
            Object.values(symbols).map(({ build }) => build),
            key
        )
        const frames = Probe.frames(markup)

        Probe.assertCovered(markup, key, drawn(extent))
        assert.equal(frames.length, 1)
        // The pins are 20 long and belong to the symbol.
        Probe.assertFramed(frames[0], drawn(extent), 24)
    }
})

/**
 * Verifies both parts of one native component have areas of their own and
 * nothing between them belongs to either.
 */
test('native parts of one component keep their own areas', async () => {
    const first = drawn([100, 240, 160, 300])
    const second = drawn([300, 260, 400, 300])
    const markup = await drawSheet(
        [
            (owner) =>
                createPartRecords(
                    owner,
                    'U2',
                    [100, 300],
                    [
                        createRectangleRecord([100, 240], [160, 300]),
                        createPinRecord(1, [160, 270], 0)
                    ],
                    { part: 1, parts: 2 }
                ),
            (owner) =>
                createPartRecords(
                    owner,
                    'U2',
                    [300, 300],
                    [
                        createRectangleRecord([300, 260], [400, 300]),
                        createPinRecord(2, [400, 280], 0)
                    ],
                    { part: 2, parts: 2 }
                )
        ],
        'U2'
    )
    const frames = Probe.frames(markup)

    Probe.assertCovered(markup, 'U2', first)
    Probe.assertCovered(markup, 'U2', second)
    assert.equal(Probe.pick(markup, 230, SHEET_HEIGHT - 280), '')
    assert.equal(frames.length, 2)
    Probe.assertFramed(frames[0], first, 24)
    Probe.assertFramed(frames[1], second, 24)
})

/**
 * Verifies a native sheet symbol is covered over its whole box and framed
 * behind the entries that stand on it.
 */
test('a native sheet symbol is covered', async () => {
    const extent = drawn([80, 80, 240, 180])
    const markup = await drawSheet(
        [
            (owner) => [
                '|RECORD=15|Location.X=80|Location.Y=180|XSize=160|YSize=100' +
                    '|IsSolid=T|AreaColor=8454016|UniqueID=SHEETONE',
                `|RECORD=16|OwnerIndex=${owner}|Side=1|DistanceFromTop=3` +
                    '|IOType=1|Style=3|Name=LANE_A',
                `|RECORD=32|OwnerIndex=${owner}|IndexInSheet=-1` +
                    '|Location.X=80|Location.Y=182|FontID=1|Text=CHILD'
            ]
        ],
        'CHILD'
    )
    const frame = markup.indexOf('<g class="schematic-symbol-highlight"')

    Probe.assertCovered(markup, 'CHILD', extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
    assert.ok(frame > 0 && frame < markup.indexOf('>LANE_A<'))
})

/**
 * Verifies a native part without graphics is covered over its visible text,
 * also when its origin lies elsewhere.
 */
test('a native part without graphics is covered over its text', async () => {
    const markup = await drawSheet(
        [
            (owner) =>
                createPartRecords(owner, 'NOTE1', [600, 500], [], {
                    label: [640, 420]
                })
        ],
        'NOTE1'
    )

    assert.equal(Probe.pick(markup, 650, SHEET_HEIGHT - 423), 'NOTE1')
    assert.equal(Probe.pick(markup, 600, SHEET_HEIGHT - 500), '')
})

/**
 * Verifies a small native symbol stays selectable within a large one.
 */
test('a small native symbol lies on top of a large one', async () => {
    const small = (owner) =>
        createPartRecords(
            owner,
            'C1',
            [640, 240],
            [
                createPolylineRecord([
                    [630, 235],
                    [650, 235]
                ]),
                createPolylineRecord([
                    [630, 245],
                    [650, 245]
                ])
            ]
        )
    const large = (owner) =>
        createPartRecords(
            owner,
            'U3',
            [560, 340],
            [createRectangleRecord([560, 140], [760, 340])]
        )

    for (const builders of [
        [small, large],
        [large, small]
    ]) {
        const markup = await drawSheet(builders, '')

        Probe.assertCovered(markup, 'C1', drawn([630, 235, 650, 245]))
        assert.equal(Probe.pick(markup, 580, SHEET_HEIGHT - 320), 'U3')
        assert.equal(Probe.pick(markup, 740, SHEET_HEIGHT - 160), 'U3')
    }
})

/**
 * Verifies the fill of a selection frame hides neither the body nor the lines of
 * a native symbol that stands beside the grid of whole units. The picture
 * rounds the numbers of its body.
 */
test('a native selection frame lies behind the lines of its symbol', async () => {
    const markup = await drawSheet(
        [
            (owner) =>
                createPartRecords(
                    owner,
                    'U1',
                    [100, 500],
                    [
                        createRectangleRecord([100, 400], [200, 500]) +
                            '|Location.X_Frac=28386|Corner.Y_Frac=14171',
                        createPinRecord(1, [100, 480], 2)
                    ]
                )
        ],
        'U1'
    )
    const frame = markup.indexOf('<g class="schematic-symbol-highlight"')

    assert.match(
        markup.slice(0, frame),
        /<rect class="schematic-rectangle" x="100\.28" [^>]*>$/
    )
    assert.ok(frame < markup.indexOf('class="schematic-pin-line"'))
})
