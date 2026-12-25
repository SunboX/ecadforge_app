import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords
} from '../helpers/FakeNativeSchematicBuffers.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

/** Made-up files of every format, and an archive with several of them. */
const LOADS = {
    'a KiCad board': { 'board.kicad_pcb': FakeProjectArchives.BOARD },
    'an Altium sheet': { 'sheet.SchDoc': FakeProjectArchives.SHEET },
    'a Gerber layer': { 'layer.gtl': FakeProjectArchives.LAYER },
    'a CircuitJSON file': {
        'parts.circuit.json': FakeProjectArchives.circuit(3)
    },
    'an archive': {
        'project.zip': FakeProjectArchives.zip({
            'project/sheet.SchDoc': FakeProjectArchives.SHEET,
            'project/other.SchDoc': FakeProjectArchives.SHEET,
            'project/sheet.PrjPcb': FakeProjectArchives.PROJECT
        })
    },
    'files of all formats': {
        'board.kicad_pcb': FakeProjectArchives.BOARD,
        'sheet.SchDoc': FakeProjectArchives.SHEET,
        'layer.gtl': FakeProjectArchives.LAYER,
        'parts.circuit.json': FakeProjectArchives.circuit(3)
    }
}

/**
 * Loads the texts of all languages.
 * @returns {Promise<Record<string, string>[]>}
 */
async function readCatalogs() {
    const folder = new URL('../../src/i18n/', import.meta.url)
    const names = (await readdir(folder)).filter((name) => /json$/.test(name))

    return Promise.all(
        names.map(async (name) =>
            JSON.parse(await readFile(new URL(name, folder), 'utf8'))
        )
    )
}

/**
 * Opens files and collects how the load goes on.
 * @param {{ [name: string]: string | ArrayBuffer }} files Contents by name.
 * @param {object} [options] Other options of the parser.
 * @returns {Promise<{ result: object, rows: import('../../src/core/ecad/EcadProjectProgress.mjs').LoadRow[] }>}
 */
async function parse(files, options = {}) {
    const rows = []
    const entries = Object.entries(files).map(([name, content]) => ({
        name,
        buffer:
            typeof content === 'string'
                ? new TextEncoder().encode(content).buffer
                : content.slice(0)
    }))
    const result = await EcadParserService.parseEntries(entries, {
        worker: false,
        onProgress: (row) => rows.push(row),
        ...options
    })

    return { result, rows }
}

/**
 * Creates a KiCad board with many tracks.
 * @param {number} count Number of tracks.
 * @returns {string} File text.
 */
function largeBoard(count) {
    const tracks = Array.from(
        { length: count },
        (_, index) =>
            ` (segment (start ${index % 90} 1) (end ${index % 90} 9)` +
            ` (width 0.2) (layer "F.Cu") (net 1))`
    )

    return (
        '(kicad_pcb (version 20241229)' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 1 "LINE")' +
        ` (gr_line (start 0 0) (end 90 0) (layer "Edge.Cuts"))${tracks.join('')})`
    )
}

/**
 * Creates an Altium sheet with many lines.
 * @param {number} count Number of lines.
 * @returns {ArrayBuffer}
 */
function largeSheet(count) {
    const lines = Array.from(
        { length: count },
        (_, index) =>
            `|RECORD=13|Location.X=20|Location.Y=${index % 100}` +
            `|Corner.X=90|Corner.Y=${index % 100}|LineWidth=1|Color=128`
    )

    return createNativeSchematicBuffer([
        ...createNativeSheetRecords(200, 120),
        ...lines
    ])
}

/**
 * Creates a package of Gerber layers with many traces.
 * @param {number} count Number of traces on each layer.
 * @returns {ArrayBuffer} Archive.
 */
function largePackage(count) {
    const traces = Array.from({ length: count }, (_, index) => {
        const y = String((index % 900) * 100).padStart(6, '0')
        return `X010000Y${y}D02*\nX020000Y${y}D01*`
    })
    const layer = FakeProjectArchives.LAYER.replace(
        'M02*',
        () => traces.join('\n') + '\nM02*'
    )

    return FakeProjectArchives.zip(
        Object.fromEntries(
            ['gtl', 'gbl', 'gts', 'gbs', 'gto', 'gbo'].map((ending) => [
                'board.' + ending,
                layer
            ])
        )
    )
}

for (const [name, files] of Object.entries(LOADS)) {
    test(`${name} tells its way from the start to the view`, async () => {
        const { result, rows } = await parse(files)
        const catalogs = await readCatalogs()

        assert.ok(rows.length > 1)
        for (const { key, fraction, stepEnd, rest } of rows) {
            assert.ok(fraction >= 0 && fraction < 1, key)
            assert.ok(stepEnd >= fraction && stepEnd <= 1, key)
            assert.ok(rest > 0 && Number.isFinite(rest), key)
            for (const texts of catalogs) assert.ok(texts[key], key)
        }
        assert.equal(rows.at(-1).key, 'progress.preparingView')
        assert.equal(rows.at(-1).stepEnd, 1)

        // Whoever watches gets the same documents.
        const plain = await parse(files, { onProgress: undefined })
        assert.deepEqual(plain.rows, [])
        assert.deepEqual(result, plain.result)
    })
}

for (const [fileName, content] of [
    ['board.kicad_pcb', largeBoard(4000)],
    ['sheet.SchDoc', largeSheet(4000)],
    ['package.zip', largePackage(1000)]
]) {
    test(`the bar moves on inside a single large file: ${fileName}`, async (t) => {
        // A clock that goes on with every look at it.
        let now = 0
        t.mock.method(Date, 'now', () => (now += 20))

        const { rows } = await parse({ [fileName]: content })
        const steps = rows.map(({ key }) => key)
        const ways = rows.slice(1, -1).map(({ fraction }, index) => {
            const way = fraction - rows[index].fraction
            assert.ok(way >= 0, steps[index + 1])
            return way
        })

        assert.ok(rows.length > 4 * new Set(steps).size, steps.join(' '))
        // Some steps run in one piece, but none is most of the load.
        assert.ok(Math.max(...ways) < 0.35, ways.join(' '))
    })
}

test('the names of the files stand beside the steps', async () => {
    const { rows } = await parse(LOADS['an archive'])
    const details = new Set(rows.map(({ detail }) => detail).filter(Boolean))

    assert.deepEqual(
        [...details],
        ['other.SchDoc · 1 / 3', 'sheet.PrjPcb · 2 / 3', 'sheet.SchDoc · 3 / 3']
    )
})

test('the first drawing is one of the steps', async () => {
    const steps = []
    await parse(LOADS['a KiCad board'], {
        onProgress: ({ key, detail }) => steps.push([key, detail]),
        firstDocument: {
            select: ([outline]) => outline.fileName,
            onNativeModel: (_native, fileName) =>
                steps.push(['drawn', fileName])
        }
    })

    const index = steps.findIndex(([key]) => key === 'progress.drawing')
    assert.deepEqual(steps.slice(index, index + 2), [
        ['progress.drawing', 'board.kicad_pcb'],
        ['drawn', 'board.kicad_pcb']
    ])
})
