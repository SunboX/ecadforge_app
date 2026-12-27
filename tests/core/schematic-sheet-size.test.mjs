import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentSummary } from '../../src/core/ecad/EcadDocumentSummary.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { ViewerSidebarOverviewRenderer } from '../../src/ui/ViewerSidebarOverviewRenderer.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'

/**
 * Encodes text the way a source file holds it.
 * @param {string} text File content.
 * @returns {ArrayBuffer}
 */
function encode(text) {
    return new TextEncoder().encode(text).buffer
}

/**
 * Parses a KiCad sheet that holds nothing but its paper.
 * @param {string} paper Paper node, or an empty text for a sheet without one.
 * @returns {object}
 */
function parseKicadSheet(paper) {
    return EcadParserService.parseArrayBuffer(
        'demo-sheet.kicad_sch',
        encode(
            '(kicad_sch (version 20231120) (generator "eeschema") ' +
                paper +
                ' (lib_symbols))'
        )
    )
}

/**
 * Parses the native schematic that holds a list of records.
 * @param {string[]} records Text records.
 * @returns {object}
 */
function parseAltiumSheet(records) {
    return EcadParserService.parseArrayBuffer(
        'demo-sheet.SchDoc',
        createNativeSchematicBuffer(records)
    )
}

/**
 * Parses CircuitJSON rows.
 * @param {object[]} rows Rows of the document.
 * @returns {object}
 */
function parseRows(rows) {
    return EcadParserService.parseArrayBuffer(
        'demo-sheet.json',
        encode(JSON.stringify(rows))
    )
}

/**
 * Builds the row of a sheet with a size.
 * @param {number | string} width Sheet width.
 * @param {number | string} height Sheet height.
 * @returns {object}
 */
function sheetRow(width, height) {
    return {
        type: 'schematic_sheet',
        schematic_sheet_id: 'sheet_1',
        name: 'Demo',
        width,
        height
    }
}

/**
 * Returns the sheet size that the summary of a document states.
 * @param {object} documentModel Loaded document.
 * @returns {string}
 */
function sizeOf(documentModel) {
    return EcadDocumentSummary.resolve(documentModel).sheetSize
}

test('the overview states the size of KiCad sheets', () => {
    for (const [paper, size] of [
        ['(paper "A4")', '297 x 210 mm'],
        ['(paper "A4" portrait)', '210 x 297 mm'],
        ['(paper "A3")', '420 x 297 mm'],
        ['(paper "USLetter")', '279.4 x 215.9 mm'],
        ['(paper "USLetter" portrait)', '215.9 x 279.4 mm'],
        ['(paper "User" 123.4 456.75)', '123.4 x 456.75 mm'],
        ['', '297 x 210 mm']
    ]) {
        assert.equal(sizeOf(parseKicadSheet(paper)), size, paper)
    }
})

test('the overview converts the size of Altium sheets to millimeters', () => {
    // Sheets count in steps of 10 mil.
    for (const [width, height, size] of [
        [1169, 827, '296.93 x 210.06 mm'],
        [827, 1169, '210.06 x 296.93 mm'],
        [1000, 500, '254 x 127 mm']
    ]) {
        assert.equal(
            sizeOf(parseAltiumSheet(createNativeSheetRecords(width, height))),
            size
        )
    }
})

test('the overview converts named Altium formats, lying and upright', () => {
    const [header] = createNativeSheetRecords(500, 500)
    // Style 10 is the letter format of 11 by 8.5 inches.
    const sheet = '|RECORD=31|SheetStyle=10|CustomX=500|CustomY=500'

    assert.equal(sizeOf(parseAltiumSheet([header, sheet])), '279.4 x 215.9 mm')
    assert.equal(
        sizeOf(parseAltiumSheet([header, sheet + '|WorkspaceOrientation=1'])),
        '215.9 x 279.4 mm'
    )
})

test('the overview keeps the size that CircuitJSON sheets state', () => {
    assert.equal(sizeOf(parseRows([sheetRow(297, 210)])), '297 x 210 mm')
    assert.equal(
        sizeOf(parseRows([sheetRow(120.125, 80.0625)])),
        '120.125 x 80.0625 mm'
    )
    assert.equal(
        sizeOf(
            parseRows([
                {
                    type: 'schematic_text',
                    schematic_text_id: 'text_1',
                    text: 'Demo',
                    font_size: 1,
                    position: { x: 0, y: 0 },
                    rotation: 0,
                    anchor: 'center',
                    color: '#000000'
                }
            ])
        ),
        ''
    )
})

test('rows of an Altium sheet keep their unit in a CircuitJSON file', () => {
    const { model } = parseAltiumSheet(createNativeSheetRecords(1169, 827))

    assert.equal(sizeOf(parseRows(model)), '296.93 x 210.06 mm')
})

test('the overview of the sidebar shows the size of a sheet', () => {
    for (const [documentModel, size] of [
        [parseKicadSheet('(paper "A3" portrait)'), '297 x 420 mm'],
        [
            parseAltiumSheet(createNativeSheetRecords(1169, 827)),
            '296.93 x 210.06 mm'
        ]
    ]) {
        assert.ok(
            ViewerSidebarOverviewRenderer.render(
                documentModel,
                (key) => key
            ).includes(size),
            size
        )
    }
})
