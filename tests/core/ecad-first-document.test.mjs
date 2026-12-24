import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { EcadFirstDocument } from '../../src/core/ecad/EcadFirstDocument.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const FILES = [{ name: 'made' }]

/**
 * Lets a viewer choose the last of the outlined documents.
 * @param {{ [format: string]: object[] }} projects Source files by format.
 * @returns {{ options: { [format: string]: any }, outlines: object[][], viewer: object }}
 */
const offer = (projects) => {
    const outlines = []
    const viewer = {
        select: (rows) => {
            outlines.push(rows)
            return rows.at(-1).fileName
        },
        onNativeModel: () => {}
    }
    return {
        options: EcadFirstDocument.loaderOptions(viewer, projects),
        outlines,
        viewer
    }
}

/**
 * Creates the entries of an opened folder.
 * @param {{ [path: string]: string }} files Contents by path.
 * @returns {{ name: string, buffer: ArrayBuffer }[]}
 */
const createEntries = (files) =>
    Object.entries(files).map(([name, text]) => ({
        name,
        buffer: new TextEncoder().encode(text).buffer
    }))

test('a viewer chooses among the outlines of all files of a design', () => {
    const { options, outlines, viewer } = offer({ altium: FILES })

    assert.deepEqual(Object.keys(options), ['altium'])
    const { select, onNativeModel } = options.altium.firstDocument
    assert.equal(onNativeModel, viewer.onNativeModel)
    assert.equal(
        select([
            'made/Board.PCBDOC',
            'made/Lands.PcbLib',
            'made/Parts.SchLib',
            'made/made.PrjPcb',
            'made/v1.2/Sheet.SchDoc'
        ]),
        'made/v1.2/Sheet.SchDoc'
    )
    assert.deepEqual(
        outlines[0].map(({ kind, sourceFormat }) => [kind, sourceFormat]),
        [
            ['pcb', 'altium'],
            ['pcb-library', 'altium'],
            ['schematic-library', 'altium'],
            ['document', 'altium'],
            ['schematic', 'altium']
        ]
    )
})

test('fabrication files take their place in the result', () => {
    const kicad = offer({ kicad: FILES, gerber: FILES, altium: [] })
    kicad.options.kicad.firstDocument.select(['sheet.kicad_sch'])
    assert.deepEqual(
        kicad.outlines[0].map(({ fileName, kind }) => [fileName, kind]),
        [
            ['', 'pcb'],
            ['sheet.kicad_sch', 'schematic']
        ]
    )

    const altium = offer({ altium: FILES, gerber: FILES })
    altium.options.altium.firstDocument.select(['Sheet.SchDoc'])
    assert.deepEqual(
        altium.outlines[0].map(({ sourceFormat }) => sourceFormat),
        ['altium', 'gerber']
    )
})

test('only a single design format hands over its first document', () => {
    for (const projects of [
        {},
        { altium: [], kicad: [] },
        { gerber: FILES },
        { circuitjson: FILES },
        { altium: FILES, kicad: FILES },
        { kicad: FILES, circuitjson: FILES }
    ]) {
        assert.deepEqual(offer(projects).options, {})
    }
    assert.deepEqual(
        EcadFirstDocument.loaderOptions(undefined, { kicad: FILES }),
        {}
    )
})

test('outlines tell the rules as much as the finished documents', async () => {
    const projects = [
        {
            'made/sheet.SchDoc': FakeProjectArchives.SHEET,
            'made/made.PrjPcb': FakeProjectArchives.PROJECT
        },
        {
            'made/board.kicad_pcb': FakePartDocuments.board(),
            'made/copy/sheet.kicad_sch': FakePartDocuments.sheet(),
            'made/land.kicad_mod': FakePartDocuments.footprint()
        }
    ]
    const facts = (documentModel) => ({
        fileName: EcadDocumentType.fileName(documentModel),
        kind: EcadDocumentType.kind(documentModel),
        isLibrary: EcadDocumentType.isLibrary(documentModel),
        depth: EcadDocumentType.pathDepth(documentModel)
    })

    for (const files of projects) {
        let outlines = []
        const { documents } = await EcadParserService.parseEntries(
            createEntries(files),
            {
                worker: false,
                firstDocument: {
                    select: (rows) => {
                        outlines = rows
                        return ''
                    },
                    onNativeModel: () => assert.fail('Nothing was chosen.')
                }
            }
        )
        assert.equal(documents.length, Object.keys(files).length)
        assert.deepEqual(outlines.map(facts), documents.map(facts))
    }
})

test('the chosen document comes first and changes no result', async () => {
    const files = {
        'made/board.kicad_pcb': FakePartDocuments.board(),
        'made/sheet.kicad_sch': FakePartDocuments.sheet()
    }
    const calls = []
    const result = await EcadParserService.parseEntries(createEntries(files), {
        worker: false,
        firstDocument: {
            select: () => 'made/sheet.kicad_sch',
            onNativeModel: (native, fileName) =>
                calls.push([fileName, native.kind, native.schematic.components])
        }
    })
    const plain = await EcadParserService.parseEntries(createEntries(files), {
        worker: false
    })

    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0].slice(0, 2), [
        'made/sheet.kicad_sch',
        'schematic'
    ])
    assert.equal(calls[0][2].length, 1)
    assert.deepEqual(result.documents, plain.documents)
    assert.deepEqual(result.diagnostics, plain.diagnostics)
})
