import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords,
    spellFieldNamesInUpperCase
} from '../helpers/FakeNativeSchematicBuffers.mjs'

/**
 * Creates one sheet symbol record.
 * @param {number} drawingOrder Drawing-order value of the symbol.
 * @param {number} x Left edge.
 * @param {number} y Top edge.
 * @param {number} width Symbol width.
 * @param {number} height Symbol height.
 * @returns {string}
 */
function createSheetSymbolRecord(drawingOrder, x, y, width, height) {
    return (
        '|RECORD=15|IndexInSheet=' +
        drawingOrder +
        '|Location.X=' +
        x +
        '|Location.Y=' +
        y +
        '|XSize=' +
        width +
        '|YSize=' +
        height +
        '|Color=128|AreaColor=8454016|IsSolid=T'
    )
}

/**
 * Creates one sheet entry record that names its sheet symbol by object number.
 * The left side is the default and is left out, as native files do.
 * @param {number} ownerObjectNumber Object number of the owning sheet symbol.
 * @param {string} name Neutral entry name.
 * @param {number} side Side code: 0 left, 1 right, 2 top, 3 bottom.
 * @param {number} distance Distance from the top or left corner in tens.
 * @returns {string}
 */
function createSheetEntryRecord(ownerObjectNumber, name, side, distance) {
    return (
        '|RECORD=16|OwnerIndex=' +
        ownerObjectNumber +
        (side ? '|Side=' + side : '') +
        '|DistanceFromTop=' +
        distance +
        '|IOType=3|Color=128|AreaColor=8454143|TextColor=128|Name=' +
        name
    )
}

/**
 * Lists the records of a generated native schematic with two sheet symbols.
 * The drawing-order values of the symbols differ from their object numbers,
 * so an entry reaches its symbol through the object number only.
 * @returns {string[]}
 */
function createHierarchySchematicRecords() {
    return [
        ...createNativeSheetRecords(600, 400),
        // Object 1 with its two entries as objects 2 and 3.
        createSheetSymbolRecord(4, 100, 300, 120, 100),
        createSheetEntryRecord(1, 'LANE_A', 0, 2),
        createSheetEntryRecord(1, 'LANE_B', 1, 5),
        // Object 4 with its three entries as objects 5 to 7.
        createSheetSymbolRecord(0, 340, 260, 100, 80),
        createSheetEntryRecord(4, 'LANE_C', 2, 3),
        createSheetEntryRecord(4, 'LANE_D', 3, 7),
        createSheetEntryRecord(4, 'LANE_E', 0, 4)
    ]
}

/**
 * Reads the drawn sheet symbol rectangles from schematic markup.
 * @param {string} markup Rendered schematic markup.
 * @returns {{ x: number, y: number, width: number, height: number }[]}
 */
function readSheetSymbolBoxes(markup) {
    const pattern =
        /<rect class="schematic-sheet-symbol" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g

    return [...markup.matchAll(pattern)].map((match) => ({
        x: Number(match[1]),
        y: Number(match[2]),
        width: Number(match[3]),
        height: Number(match[4])
    }))
}

/**
 * Reads the drawn sheet entries from schematic markup. The first polygon
 * point of an entry is its connection point on the symbol outline.
 * @param {string} markup Rendered schematic markup.
 * @returns {Record<string, { x: number, y: number }>}
 */
function readSheetEntryAnchors(markup) {
    const pattern =
        /<g class="schematic-sheet-entry"><polygon class="schematic-sheet-entry-shape" points="([^", ]+),([^", ]+)[^"]*"[^>]*>(.*?)<\/g>/g

    return Object.fromEntries(
        [...markup.matchAll(pattern)].map((match) => [
            match[3].replace(/<[^>]+>/g, '').trim(),
            { x: Number(match[1]), y: Number(match[2]) }
        ])
    )
}

/**
 * Loads a generated hierarchical sheet through the project loader and checks
 * that every sheet entry is drawn on the outline of the sheet symbol that
 * owns it.
 * @param {string[]} records Text records of the generated schematic.
 * @returns {Promise<void>}
 */
async function assertSheetEntriesOnTheirSheetSymbols(records) {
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

    const markup = EcadRendererService.renderSchematic(sheet)
    const boxes = readSheetSymbolBoxes(markup)
    const wide = boxes.find((box) => box.width === 120)
    const narrow = boxes.find((box) => box.width === 100)

    assert.equal(boxes.length, 2)
    assert.ok(wide)
    assert.ok(narrow)
    // The drawing runs downwards, so a distance from the top edge of a symbol
    // adds to the drawn top edge of its rectangle.
    assert.deepEqual(readSheetEntryAnchors(markup), {
        LANE_A: { x: wide.x, y: wide.y + 20 },
        LANE_B: { x: wide.x + wide.width, y: wide.y + 50 },
        LANE_C: { x: narrow.x + 30, y: narrow.y },
        LANE_D: { x: narrow.x + 70, y: narrow.y + narrow.height },
        LANE_E: { x: narrow.x, y: narrow.y + 40 }
    })
}

/**
 * Verifies a hierarchical sheet loads through the project loader and draws
 * every sheet entry on the outline of the sheet symbol that owns it.
 */
test('EcadParserService draws native Altium sheet entries on their sheet symbols', async () => {
    await assertSheetEntriesOnTheirSheetSymbols(
        createHierarchySchematicRecords()
    )
})

/**
 * Verifies the same sheet draws the same way when its stream spells every
 * field name in upper case, as some native files do.
 */
test('EcadParserService draws native Altium sheet entries of upper-case streams on their sheet symbols', async () => {
    await assertSheetEntriesOnTheirSheetSymbols(
        spellFieldNamesInUpperCase(createHierarchySchematicRecords())
    )
})
