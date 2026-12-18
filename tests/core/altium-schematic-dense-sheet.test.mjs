import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'

const PART_COUNT = 96

/**
 * Lists the records of one placed part in native order: the part, its pin and
 * designator, then its model list with a nested model and model parameters.
 * Every owned record names the object number of its owner.
 * @param {number} objectNumber Object number of the part record.
 * @param {string} label Neutral designator text.
 * @param {number} x Part x position.
 * @returns {string[]}
 */
function createPartRecords(objectNumber, label, x) {
    return [
        '|RECORD=1|LibReference=BOX_' +
            label +
            '|PartCount=2|DisplayModeCount=1|OwnerPartId=-1|Location.X=' +
            x +
            '|Location.Y=120|CurrentPartId=1|UniqueID=UID' +
            label,
        '|RECORD=2|OwnerIndex=' +
            objectNumber +
            '|OwnerPartId=1|PinConglomerate=58|PinLength=20|Location.X=' +
            (x + 20) +
            '|Location.Y=120|Name=SIG_' +
            label +
            '|Designator=1',
        '|RECORD=34|OwnerIndex=' +
            objectNumber +
            '|IndexInSheet=-1|OwnerPartId=-1|Location.X=' +
            x +
            '|Location.Y=140|Color=8388608|FontID=1|Text=' +
            label +
            '|Name=Designator',
        '|RECORD=44|OwnerIndex=' + objectNumber,
        '|RECORD=45|OwnerIndex=' +
            (objectNumber + 3) +
            '|IndexInSheet=-1|ModelName=SHAPE_' +
            label +
            '|ModelType=PCBLIB|DatafileCount=0|IsCurrent=T',
        '|RECORD=48|OwnerIndex=' + (objectNumber + 4),
        '|RECORD=41|OwnerIndex=' +
            (objectNumber + 5) +
            '|IndexInSheet=-1|OwnerPartId=-1|Name=KIND_' +
            label +
            '|Text=ALPHA|IsHidden=T'
    ]
}

/**
 * Creates a generated native schematic whose sheet holds many placed parts.
 * @param {number} partCount Number of placed parts.
 * @returns {ArrayBuffer}
 */
function createDenseSchematicBuffer(partCount) {
    const records = createNativeSheetRecords(1200, 300)

    for (let index = 0; index < partCount; index += 1) {
        // The sheet is object zero and every part spans seven objects.
        records.push(
            ...createPartRecords(1 + index * 7, 'N' + index, 40 + index * 10)
        )
    }

    return createNativeSchematicBuffer(records)
}

/**
 * Verifies a project whose sheet holds many placed parts loads completely and
 * renders the parts of that sheet.
 */
test('EcadParserService loads a native Altium schematic with many placed parts', async () => {
    const result = await EcadParserService.parseEntries([
        {
            name: 'Neutral_Dense.PrjPcb',
            buffer: new TextEncoder().encode(`[Design]
Version=1.0

[Document1]
DocumentPath=Sheets/01_Dense.SchDoc
`).buffer
        },
        {
            name: 'Sheets/01_Dense.SchDoc',
            buffer: createDenseSchematicBuffer(PART_COUNT)
        }
    ])
    const sheet = result.documents.find((documentModel) =>
        /\.SchDoc$/i.test(String(documentModel?.source?.fileName || ''))
    )

    assert.deepEqual(result.diagnostics, [])
    assert.ok(sheet)

    const markup = EcadRendererService.renderSchematic(sheet)

    assert.match(markup, new RegExp(PART_COUNT + ' components'))
    assert.match(markup, />N0<\/text>/)
    assert.match(markup, new RegExp('>N' + (PART_COUNT - 1) + '</text>'))
})
