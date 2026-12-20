import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadDocumentConnectivity } from '../../src/core/ecad/EcadDocumentConnectivity.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'

// Width and height of the sheet format that the style number 1 stands for.
const FORMAT_A3 = { width: 1550, height: 1110 }

/**
 * Lists the records of one placed part with a single pin that points left.
 * @param {number} owner Object number of the part record.
 * @param {string} designator Neutral designator.
 * @param {string} pinNumber Pin number.
 * @param {number} x Left end of the pin, where a wire connects.
 * @param {number} y Height of the pin.
 * @param {{ part?: number, parts?: number }} [section] Shown part of a
 * component and the number of its parts.
 * @returns {string[]}
 */
function createPartRecords(
    owner,
    designator,
    pinNumber,
    x,
    y,
    { part = 1, parts = 1 } = {}
) {
    return [
        // Native files count one part more than the component has.
        `|RECORD=1|LibReference=BOX|DesignItemId=BOX|PartCount=${parts + 1}` +
            `|DisplayModeCount=1|OwnerPartId=-1|CurrentPartId=${part}` +
            `|Location.X=${x + 40}|Location.Y=${y}|UniqueID=UID${owner}`,
        `|RECORD=2|OwnerIndex=${owner}|OwnerPartId=${part}|PinConglomerate=58` +
            `|PinLength=20|Location.X=${x + 20}|Location.Y=${y}` +
            `|Name=SIG_${pinNumber}|Designator=${pinNumber}`,
        `|RECORD=34|OwnerIndex=${owner}|IndexInSheet=-1|OwnerPartId=-1` +
            `|Location.X=${x + 40}|Location.Y=${y + 20}|FontID=1` +
            `|Text=${designator}|Name=Designator`
    ]
}

/**
 * Creates one wire record.
 * @param {number[][]} points Corner points.
 * @returns {string}
 */
function createWireRecord(points) {
    return (
        `|RECORD=27|LocationCount=${points.length}` +
        points
            .map(([x, y], index) => `|X${index + 1}=${x}|Y${index + 1}=${y}`)
            .join('')
    )
}

/**
 * Loads one generated sheet through the project loader.
 * @param {string[]} records Text records of the sheet.
 * @returns {Promise<object>}
 */
async function loadSheet(records) {
    const result = await EcadParserService.parseEntries([
        {
            name: 'neutral_sheet.SchDoc',
            buffer: createNativeSchematicBuffer(records)
        }
    ])

    assert.equal(result.documents.length, 1)

    return result.documents[0]
}

/**
 * Lists the pins of every net by the name of the net.
 * @param {object} sheet Loaded sheet.
 * @returns {Record<string, string[]>}
 */
function listPinsByNet(sheet) {
    return Object.fromEntries(
        EcadDocumentConnectivity.resolve(sheet).nets.map((net) => [
            net.name,
            net.pins.map((pin) => pin.refdes + '.' + pin.pinNumber).sort()
        ])
    )
}

/**
 * Reads the drawn sheet size from schematic markup.
 * @param {string} markup Rendered schematic markup.
 * @returns {{ width: number, height: number }}
 */
function readSheetSize(markup) {
    const match =
        /<rect class="sheet-backdrop" x="0" y="0" width="([^"]+)" height="([^"]+)"/u.exec(
            markup
        )

    return { width: Number(match?.[1]), height: Number(match?.[2]) }
}

/**
 * Verifies that pins are on one net that only a contact joins, such as a power
 * port on a pin end or two pin ends that meet.
 */
test('Altium objects that touch without a wire are on one net', async () => {
    const sheet = await loadSheet([
        ...createNativeSheetRecords(600, 400),
        ...createPartRecords(1, 'U1', '1', 100, 300),
        '|RECORD=17|Location.X=100|Location.Y=300|Style=4|Orientation=3|Text=RAIL_A',
        ...createPartRecords(5, 'U2', '1', 300, 200),
        ...createPartRecords(8, 'U3', '1', 300, 200)
    ])
    const pinsByNet = listPinsByNet(sheet)

    assert.deepEqual(pinsByNet.RAIL_A, ['U1.1'])
    assert.ok(
        Object.values(pinsByNet).some((pins) => pins.join(' ') === 'U2.1 U3.1')
    )
})

/**
 * Verifies that wires less than one unit apart keep their own nets. Their
 * coordinates differ in the decimals only, which a sheet that is drawn off
 * the grid stores beside the whole units.
 */
test('Altium wires that differ in their decimals only stay different nets', async () => {
    const sheet = await loadSheet([
        ...createNativeSheetRecords(600, 400),
        '|RECORD=27|LocationCount=2|X1=100|X1_Frac=10000|Y1=300|X2=100|X2_Frac=10000|Y2=200',
        '|RECORD=25|Location.X=100|Location.X_Frac=10000|Location.Y=260|FontID=1|Text=LANE_A',
        '|RECORD=27|LocationCount=2|X1=100|X1_Frac=90000|Y1=300|X2=100|X2_Frac=90000|Y2=200',
        '|RECORD=25|Location.X=100|Location.X_Frac=90000|Location.Y=240|FontID=1|Text=LANE_B'
    ])

    assert.deepEqual(Object.keys(listPinsByNet(sheet)).sort(), [
        'LANE_A',
        'LANE_B'
    ])
})

/**
 * Verifies that a component is one entry of the BOM and of the net list, also
 * when the sheet draws it in several parts.
 */
test('Altium components drawn in several parts count once', async () => {
    const sheet = await loadSheet([
        ...createNativeSheetRecords(600, 400),
        ...createPartRecords(1, 'U1', '1', 100, 300, { part: 1, parts: 2 }),
        ...createPartRecords(4, 'U1', '2', 100, 200, { part: 2, parts: 2 }),
        createWireRecord([
            [100, 300],
            [60, 300],
            [60, 200],
            [100, 200]
        ])
    ])
    const rows = EcadDocumentBom.resolve(sheet)

    assert.deepEqual(
        rows.map((row) => [row.designators, row.quantity]),
        [[['U1'], 1]]
    )
    assert.deepEqual(Object.values(listPinsByNet(sheet)), [['U1.1', 'U1.2']])
})

/**
 * Verifies that a sheet has the size of its standard format although its
 * record stores a custom size too, and that a custom sheet has that size.
 */
test('Altium sheets have the size of their format or their custom size', async () => {
    const [header, customSheet] = createNativeSheetRecords(640, 420)
    const standardSheet = customSheet.replace(
        '|UseCustomSheet=T',
        '|SheetStyle=1'
    )
    const sizes = []

    for (const sheetRecord of [standardSheet, customSheet]) {
        const sheet = await loadSheet([
            header,
            sheetRecord,
            createWireRecord([
                [100, 100],
                [200, 100]
            ])
        ])

        sizes.push(readSheetSize(EcadRendererService.renderSchematic(sheet)))
    }

    assert.deepEqual(sizes, [FORMAT_A3, { width: 640, height: 420 }])
})
