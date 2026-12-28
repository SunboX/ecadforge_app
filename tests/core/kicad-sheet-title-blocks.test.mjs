import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

const ENCODER = new TextEncoder()

/**
 * Writes a generated sheet symbol.
 * @param {string} id Identifier of the sheet.
 * @param {string} name Name of the sheet.
 * @param {string} file File that the sheet shows.
 * @param {string} parent Path of the parent sheet.
 * @param {string} page Page of the sheet.
 * @returns {string} Native sheet symbol.
 */
function link(id, name, file, parent, page) {
    return `(sheet (at 20 20) (size 20 10) (uuid "${id}")
        (property "Sheetname" "${name}") (property "Sheetfile" "${file}")
        (instances (project "demo" (path "${parent}" (page "${page}")))))`
}

/**
 * Writes a generated schematic.
 * @param {string} id Identifier of the file.
 * @param {string} [content] Its sheet symbols and pages.
 * @returns {string} Native schematic.
 */
function schematic(id, content = '') {
    return `(kicad_sch (version 20250114) (generator "fake") (uuid "${id}")
        (paper "A4") (lib_symbols) ${content})`
}

const FILES = {
    'demo.kicad_pro': JSON.stringify({ sheets: [['top', 'Root']] }),
    'demo.kicad_sch': schematic(
        'top',
        link('s-a', 'Power', 'power.kicad_sch', '/top', '3') +
            link('s-b', 'Ports', 'ports.kicad_sch', '/top', '2') +
            '(sheet_instances (path "/" (page "1")))'
    ),
    'power.kicad_sch': schematic(
        'a',
        link('s-c', 'Filter', 'filter.kicad_sch', '/top/s-a', '4')
    ),
    'ports.kicad_sch': schematic('b'),
    'filter.kicad_sch': schematic('c')
}

const PLACES = {
    'demo.kicad_sch': ['Sheet: /', 'Id: 1/4'],
    'power.kicad_sch': ['Sheet: /Power/', 'Id: 3/4'],
    'ports.kicad_sch': ['Sheet: /Ports/', 'Id: 2/4'],
    'filter.kicad_sch': ['Sheet: /Power/Filter/', 'Id: 4/4']
}

/**
 * Lists what the title block in a drawing states about the place of its sheet.
 * @param {object} documentModel Loaded document.
 * @returns {string[]} Path and page.
 */
function place(documentModel) {
    const drawing = EcadRendererService.renderSchematic(documentModel)
    return ['Sheet', 'Id'].map(
        (label) =>
            drawing.match(
                new RegExp(`aria-label="(${label}: [^"]*)"`, 'u')
            )?.[1]
    )
}

test('the title block of every KiCad sheet states its own path and page', async () => {
    for (const first of Object.keys(PLACES)) {
        let early
        const { documents } = await EcadParserService.parseEntries(
            Object.entries(FILES).map(([name, text]) => ({
                name,
                buffer: ENCODER.encode(text).buffer
            })),
            {
                worker: false,
                firstDocument: {
                    select: () => first,
                    onNativeModel(native) {
                        early = native.schematic.sheet.titleBlock
                    }
                }
            }
        )
        const drawn = Object.fromEntries(
            documents.map((documentModel) => [
                EcadDocumentType.fileName(documentModel),
                place(documentModel)
            ])
        )
        assert.deepEqual(drawn, PLACES)
        // The first drawing already has the values of the finished one.
        assert.deepEqual(
            [
                `Sheet: ${early.sheetPath}`,
                `Id: ${early.sheetNumber}/${early.sheetTotal}`
            ],
            PLACES[first]
        )
    }
})
