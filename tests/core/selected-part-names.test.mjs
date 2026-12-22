import assert from 'node:assert/strict'
import test from 'node:test'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const LIBRARY = 'made/parts.kicad_sym'
const SHEET = 'made/sheet.circuit.json'

/**
 * Opens a fake symbol library with one symbol for each name.
 * @param {string[]} names Symbol names.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function openLibrary(names) {
    const symbols = names.map((name) =>
        FakePartDocuments.symbol({ name }).replace('"Made:', '"')
    )
    return FakePartDocuments.open({
        [LIBRARY]: `(kicad_symbol_lib (version 20251024) (generator "fake")
            ${symbols.join('\n')})`
    })
}

/**
 * Opens a fake sheet whose parts state a kind, but no footprint.
 * @param {string[]} references References of the parts.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function openSheet(references) {
    return FakePartDocuments.open({
        [SHEET]: JSON.stringify(
            references.flatMap((name, index) => [
                {
                    type: 'source_component',
                    source_component_id: 'source_' + index,
                    name,
                    ftype: 'simple_resistor',
                    resistance: 1000
                },
                {
                    type: 'schematic_component',
                    schematic_component_id: 'drawn_' + index,
                    source_component_id: 'source_' + index,
                    center: { x: index * 5, y: 0 },
                    size: { width: 2, height: 1 }
                }
            ])
        )
    })
}

/**
 * Lists the names of the files that hold the part itself.
 * @param {string[]} paths Paths of the archive.
 * @returns {string[]} Sorted file names without folders.
 */
function partFiles(paths) {
    return paths
        .filter((path) => /^(?:kicad|altium|circuitjson)\/[^/]+$/u.test(path))
        .map((path) => path.split('/').at(-1))
        .sort()
}

test('exported library symbols keep their own names in every format', async () => {
    const names = ['UNEVEN', 'EVEN_2']
    const documents = await openLibrary(names)

    for (const part of names) {
        const files = {}
        for (const format of ['kicad', 'altium', 'circuitjson']) {
            const result = await FakePartDocuments.export(format, documents, {
                active: LIBRARY,
                part
            })
            files[format] = partFiles(result.paths)
            if (format !== 'kicad') continue
            const symbol = result
                .tree(`kicad/${part}.kicad_sym`)
                .find((node) => Array.isArray(node) && node[0] === 'symbol')
            assert.equal(symbol[1], part)
        }
        assert.deepEqual(files, {
            kicad: [part + '.kicad_mod', part + '.kicad_sym'],
            altium: [part + '.PcbLib', part + '.SchLib'],
            circuitjson: [part + '.circuit.json']
        })
    }
})

test('a part without a footprint is exported under its reference, not under its kind', async () => {
    const documents = await openSheet(['R1', 'R2'])

    for (const part of ['R1', 'R2']) {
        const { paths } = await FakePartDocuments.export('kicad', documents, {
            active: SHEET,
            part
        })
        assert.deepEqual(partFiles(paths), [
            part + '.kicad_mod',
            part + '.kicad_sym'
        ])
    }
})

test('an open reference gives file names that every system accepts', async () => {
    const documents = await openSheet(['R?'])
    const files = {}

    for (const format of ['kicad', 'altium', 'circuitjson']) {
        files[format] = await FakePartDocuments.export(format, documents, {
            active: SHEET,
            part: 'R?'
        })
        // Every folder and file counts, also those of the small project.
        assert.deepEqual(
            files[format].paths.filter((path) => /[\\:*?"<>|]/u.test(path)),
            []
        )
    }

    assert.deepEqual(partFiles(files.altium.paths), ['R_.PcbLib', 'R_.SchLib'])
    // The placed symbol finds its footprint under the name of the file.
    assert.ok(
        files.kicad.paths.includes('kicad/project/R_.pretty/R_.kicad_mod')
    )
    assert.match(
        files.kicad.text('kicad/project/R_.kicad_sch'),
        /"Footprint"\s+"R_:R_"/u
    )
})

test('a part of a board keeps the name of its footprint', async () => {
    const documents = await FakePartDocuments.open({
        'made/board.kicad_pcb': FakePartDocuments.board()
    })
    const { paths } = await FakePartDocuments.export('kicad', documents)

    assert.equal(partFiles(paths).includes('LAND.kicad_mod'), true)
})
