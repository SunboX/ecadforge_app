import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadFormatRegistry } from '../../src/core/ecad/EcadFormatRegistry.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords,
    spellFieldNamesInUpperCase
} from '../helpers/FakeNativeSchematicBuffers.mjs'

// Record types of the two texts a sheet symbol owns: its name and the file
// name of its child sheet.
const SHEET_NAME_RECORD = 32
const SHEET_FILE_NAME_RECORD = 33

// Names that the generated sheet stores in records of its own.
const STORED_NAMES = ['UNIT_A', 'UNIT_B', 'unit_a.SchDoc', 'unit_b.SchDoc']

/**
 * Creates one sheet symbol record.
 * @param {number} drawingOrder Drawing-order value of the symbol.
 * @param {number} x Left edge.
 * @param {number} y Top edge.
 * @returns {string}
 */
function createSheetSymbolRecord(drawingOrder, x, y) {
    return (
        '|RECORD=15|IndexInSheet=' +
        drawingOrder +
        '|Location.X=' +
        x +
        '|Location.Y=' +
        y +
        '|XSize=100|YSize=80|Color=128|AreaColor=8454016|IsSolid=T'
    )
}

/**
 * Creates one text record that names its sheet symbol by object number: the
 * name of the symbol or the file name of its child sheet.
 * @param {number} recordType Record type of the text.
 * @param {number} ownerObjectNumber Object number of the owning sheet symbol.
 * @param {string} text Neutral text.
 * @param {number} x Horizontal text position.
 * @param {number} y Vertical text position.
 * @returns {string}
 */
function createSheetSymbolTextRecord(
    recordType,
    ownerObjectNumber,
    text,
    x,
    y
) {
    return (
        '|RECORD=' +
        recordType +
        '|OwnerIndex=' +
        ownerObjectNumber +
        '|IndexInSheet=-1|Location.X=' +
        x +
        '|Location.Y=' +
        y +
        '|Color=8388608|FontID=1|Text=' +
        text
    )
}

/**
 * Lists the records of a generated native schematic with three sheet
 * symbols. The drawing-order values of the symbols differ from their object
 * numbers, so a text reaches its symbol through the object number only.
 * @returns {string[]}
 */
function createNamedSheetSymbolRecords() {
    return [
        ...createNativeSheetRecords(600, 400),
        // Object 1 draws its name and the file name of its child sheet as
        // objects 2 and 3.
        createSheetSymbolRecord(4, 60, 300),
        createSheetSymbolTextRecord(SHEET_NAME_RECORD, 1, 'UNIT_A', 60, 305),
        createSheetSymbolTextRecord(
            SHEET_FILE_NAME_RECORD,
            1,
            'unit_a.SchDoc',
            60,
            210
        ),
        // Object 4 hides its name and draws the file name of its child sheet
        // as objects 5 and 6.
        createSheetSymbolRecord(0, 220, 300),
        createSheetSymbolTextRecord(SHEET_NAME_RECORD, 4, 'UNIT_B', 220, 305) +
            '|IsHidden=T',
        createSheetSymbolTextRecord(
            SHEET_FILE_NAME_RECORD,
            4,
            'unit_b.SchDoc',
            220,
            210
        ),
        // Object 7 owns neither text.
        createSheetSymbolRecord(2, 380, 300)
    ]
}

/**
 * Counts by text how often schematic markup draws each of the given texts.
 * @param {string} markup Rendered schematic markup.
 * @param {string[]} texts Text contents to count.
 * @returns {Record<string, number>}
 */
function countDrawnTexts(markup, texts) {
    return Object.fromEntries(
        texts.map((text) => [text, markup.split('>' + text + '<').length - 1])
    )
}

/**
 * Loads generated schematic records through the project loader.
 * @param {string[]} records Text records of the generated schematic.
 * @returns {Promise<object>} Loaded sheet document.
 */
async function loadGeneratedSheet(records) {
    const result = await EcadParserService.parseEntries([
        {
            name: 'Neutral_Tree.PrjPcb',
            buffer: new TextEncoder().encode(`[Design]
Version=1.0

[Document1]
DocumentPath=Sheets/01_Tree.SchDoc
`).buffer
        },
        {
            name: 'Sheets/01_Tree.SchDoc',
            buffer: createNativeSchematicBuffer(records)
        }
    ])
    const sheet = result.documents.find((documentModel) =>
        /\.SchDoc$/i.test(String(documentModel?.source?.fileName || ''))
    )

    assert.deepEqual(result.diagnostics, [])
    assert.ok(sheet)

    return sheet
}

/**
 * Opens the CircuitJSON form of a loaded sheet as a document of its own, the
 * way a saved CircuitJSON file reaches the app: without the native model.
 * @param {object} sheet Loaded sheet document.
 * @returns {Promise<object>} Document read from the CircuitJSON form.
 */
async function reopenFromCircuitJson(sheet) {
    const result = await EcadParserService.parseEntries([
        {
            name: 'neutral_tree.circuit.json',
            buffer: new TextEncoder().encode(
                JSON.stringify(
                    EcadFormatRegistry.circuitJsonElementsForDocument(sheet)
                )
            ).buffer
        }
    ])

    assert.deepEqual(result.diagnostics, [])
    assert.equal(result.documents.length, 1)

    return result.documents[0]
}

/**
 * Loads a generated sheet with named sheet symbols and checks that its
 * drawing and the drawing of its CircuitJSON form show every stored name
 * once and leave the hidden name out.
 * @param {string[]} records Text records of the generated schematic.
 * @returns {Promise<void>}
 */
async function assertSheetSymbolNamesDrawnOnce(records) {
    const sheet = await loadGeneratedSheet(records)
    const reopened = await reopenFromCircuitJson(sheet)
    const expected = {
        UNIT_A: 1,
        UNIT_B: 0,
        'unit_a.SchDoc': 1,
        'unit_b.SchDoc': 1
    }

    assert.deepEqual(
        countDrawnTexts(
            EcadRendererService.renderSchematic(sheet),
            STORED_NAMES
        ),
        expected,
        'drawing of the native sheet'
    )
    assert.deepEqual(
        countDrawnTexts(
            EcadRendererService.renderSchematic(reopened),
            STORED_NAMES
        ),
        expected,
        'drawing of the CircuitJSON form'
    )
}

/**
 * Verifies a sheet symbol name that the sheet stores as a text of its own is
 * drawn once, and a hidden one not at all, whether the sheet is drawn from
 * the native file or from its CircuitJSON form.
 */
test('EcadRendererService draws stored Altium sheet symbol names once', async () => {
    await assertSheetSymbolNamesDrawnOnce(createNamedSheetSymbolRecords())
})

/**
 * Verifies the same sheet draws the same way when its stream spells every
 * field name in upper case, as some native files do.
 */
test('EcadRendererService draws stored Altium sheet symbol names of upper-case streams once', async () => {
    await assertSheetSymbolNamesDrawnOnce(
        spellFieldNamesInUpperCase(createNamedSheetSymbolRecords())
    )
})

/**
 * Verifies a sheet symbol that owns no name text keeps the label that the
 * CircuitJSON drawing generates from its name.
 */
test('EcadRendererService keeps the generated label of an Altium sheet symbol without a name text', async () => {
    const sheet = await loadGeneratedSheet(createNamedSheetSymbolRecords())
    const reopened = await reopenFromCircuitJson(sheet)
    const generatedNames = EcadFormatRegistry.circuitJsonElementsForDocument(
        sheet
    )
        .filter((element) => element.type === 'schematic_sheet_symbol')
        .map((element) => element.name)
        .filter((name) => !STORED_NAMES.includes(name))

    assert.equal(generatedNames.length, 1)
    assert.ok(generatedNames[0])
    assert.deepEqual(
        countDrawnTexts(
            EcadRendererService.renderSchematic(reopened),
            generatedNames
        ),
        { [generatedNames[0]]: 1 }
    )
})
