import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParseFailures } from '../../src/core/ecad/EcadParseFailures.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const { BOARD, LAYER, POINTER, PROJECT, SHEET } = FakeProjectArchives

/**
 * Encodes text as the bytes of a file.
 * @param {string} text File text.
 * @returns {ArrayBuffer} File bytes.
 */
function bytes(text) {
    return new TextEncoder().encode(text).buffer
}

/**
 * Opens one archive.
 * @param {Record<string, string | ArrayBuffer>} files File contents by path.
 * @returns {Promise<object>} Parse result.
 */
function open(files) {
    return EcadParserService.parseEntries([
        { name: 'project.zip', buffer: FakeProjectArchives.zip(files) }
    ])
}

/**
 * Lists the documents of a result with their format.
 * @param {object} result Parse result.
 * @returns {string[]} Format and path of every document.
 */
function documents(result) {
    return result.documents.map(
        (document) => document.source.format + ' ' + document.source.fileName
    )
}

/**
 * Lists the files of a result that did not open.
 * @param {object} result Parse result.
 * @returns {string[]} Messages of the failed files.
 */
function failures(result) {
    return EcadParseFailures.of(result.diagnostics).map(
        (failure) => failure.message
    )
}

test('EcadParserService opens an archive with the files of any one format', async () => {
    const cases = [
        [{ 'cards/one.SchDoc': SHEET }, ['altium project/cards/one.SchDoc']],
        [{ 'one.kicad_pcb': BOARD }, ['kicad project/one.kicad_pcb']],
        [{ 'one.gtl': LAYER }, ['gerber project']],
        [
            { 'one.json': FakeProjectArchives.circuit() },
            ['circuitjson project/one.json']
        ]
    ]

    for (const [files, expected] of cases) {
        const result = await open(files)

        assert.deepEqual(documents(result), expected)
        assert.deepEqual(failures(result), [])
    }
})

test('EcadParserService opens every format of a mixed archive', async () => {
    const result = await open({
        'altium/sheet.SchDoc': SHEET,
        'altium/project.PrjPcb': PROJECT,
        'circuit/board.json': FakeProjectArchives.circuit(),
        'fabrication/layer.art': LAYER,
        'kicad/board.kicad_pcb': BOARD,
        'models/part.step': 'ISO-10303-21;',
        'readme.txt': 'Placeholder.'
    })

    assert.deepEqual(documents(result).sort(), [
        'altium project/altium/project.PrjPcb',
        'altium project/altium/sheet.SchDoc',
        'circuitjson project/circuit/board.json',
        'gerber project',
        'kicad project/kicad/board.kicad_pcb'
    ])
    assert.deepEqual(failures(result), [])
    // Every toolkit returns the files of the others. Those that opened are
    // documents, and the rest is kept once.
    assert.deepEqual(result.assets.map((asset) => asset.name).sort(), [
        'project/fabrication/layer.art',
        'project/models/part.step',
        'project/readme.txt'
    ])
    const model = result.assets.find(
        (asset) => asset.name === 'project/models/part.step'
    )
    assert.equal(model.data.byteLength, 'ISO-10303-21;'.length)
})

test('EcadParserService names the unreadable files of an archive beside the others', async () => {
    const result = await open({
        'altium/pointer.PcbDoc': POINTER,
        'altium/sheet.SchDoc': SHEET,
        'kicad/board.kicad_pcb': BOARD,
        'kicad/broken.kicad_sch': 'Placeholder.'
    })

    assert.deepEqual(documents(result), [
        'altium project/altium/sheet.SchDoc',
        'kicad project/kicad/board.kicad_pcb'
    ])
    assert.equal(failures(result).length, 2)
    assert.match(
        failures(result)[0],
        /^Failed to parse project\/altium\/pointer\.PcbDoc: This file is a Git LFS pointer/u
    )
    assert.match(
        failures(result)[1],
        /^Failed to parse project\/kicad\/broken\.kicad_sch: /u
    )
})

test('EcadParserService names damaged files of an archive once', async () => {
    const files = {
        'board.kicad_pcb': BOARD,
        'circuit.json': FakeProjectArchives.circuit(400),
        'other.kicad_pcb': BOARD,
        'sheet.SchDoc': SHEET,
        'twin.SchDoc': SHEET
    }
    const damaged = ['circuit.json', 'other.kicad_pcb', 'twin.SchDoc']
    const result = await EcadParserService.parseEntries([
        {
            name: 'project.zip',
            buffer: damaged.reduce(
                FakeProjectArchives.damage,
                FakeProjectArchives.zip(files)
            )
        }
    ])

    assert.deepEqual(documents(result), [
        'altium project/sheet.SchDoc',
        'kicad project/board.kicad_pcb'
    ])
    assert.deepEqual(
        failures(result).sort(),
        damaged.map(
            (name) =>
                'Failed to parse project/' +
                name +
                ': This file is damaged in its ZIP archive.'
        )
    )
})

test('EcadParserService takes only element arrays of an archive for CircuitJSON', async () => {
    const foreign = {
        'notes/list.json': '[{"type":"note","text":"Placeholder"}]',
        'notes/numbers.json': '[1, 2, 3]',
        'package.json': '{"name":"placeholder"}'
    }
    const result = await open({
        ...foreign,
        'board.json': '\uFEFF' + FakeProjectArchives.circuit(2)
    })

    assert.deepEqual(documents(result), ['circuitjson project/board.json'])
    assert.deepEqual(failures(result), [])
    await assert.rejects(
        open(foreign),
        /^Error: Failed to parse project\.zip: This archive holds no Altium, KiCad, Gerber, or CircuitJSON document\.$/u
    )
})

test('EcadParserService keeps part values apart from fabrication data', async () => {
    // G04 is also the end of a part number.
    const list = 'Value,Count\n74XX1G04,2\n'
    const result = await EcadParserService.parseEntries([
        {
            name: 'project.zip',
            buffer: FakeProjectArchives.zip({
                'list.csv': list,
                'sheet.SchDoc': SHEET
            })
        },
        { name: 'loose.csv', buffer: bytes(list) }
    ])

    assert.deepEqual(documents(result), ['altium project/sheet.SchDoc'])
    assert.deepEqual(failures(result), [])
})

test('EcadParserService says why an archive does not open', async () => {
    const inner = FakeProjectArchives.zip({ 'sheet.SchDoc': SHEET })
    const cases = [
        [
            FakeProjectArchives.zip({ 'readme.txt': 'Placeholder.' }),
            /holds no Altium, KiCad, Gerber, or CircuitJSON document\.$/u
        ],
        [
            FakeProjectArchives.zip({ 'parts/inner.zip': inner }),
            /document\. An archive inside it has to be unpacked first: inner\.zip\.$/u
        ],
        [inner.slice(0, inner.byteLength - 30), /central-directory/u],
        [bytes('Placeholder.'), /ZIP archive is truncated\.$/u]
    ]

    for (const [buffer, reason] of cases) {
        await assert.rejects(
            EcadParserService.parseEntries([{ name: 'project.zip', buffer }]),
            (error) => {
                assert.match(error.message, /^Failed to parse project\.zip: /u)
                assert.match(error.message, reason)
                return true
            }
        )
    }
})

test('EcadParserService opens loose files beside archives that do not open', async () => {
    const result = await EcadParserService.parseEntries([
        {
            name: 'notes.zip',
            buffer: FakeProjectArchives.zip({ 'readme.txt': 'Placeholder.' })
        },
        { name: 'broken.zip', buffer: bytes('Placeholder.') },
        { name: 'sheet.SchDoc', buffer: bytes(SHEET) }
    ])

    assert.deepEqual(documents(result), ['altium sheet.SchDoc'])
    assert.deepEqual(failures(result), [
        'Failed to parse broken.zip: ZIP archive is truncated.',
        'Failed to parse notes.zip: This archive holds no Altium, KiCad, Gerber, or CircuitJSON document.'
    ])
})

test('EcadParserService names the part of a mixed archive that failed', async () => {
    const service = new EcadParserService({
        gerberProjectLoader: {
            supports() {
                return true
            },
            async loadAsync() {
                throw new Error('Layers do not close.')
            }
        }
    })
    const result = await service.parseEntries([
        {
            name: 'project.zip',
            buffer: FakeProjectArchives.zip({
                'layer.gtl': LAYER,
                'sheet.SchDoc': SHEET
            })
        }
    ])

    assert.deepEqual(documents(result), ['altium project/sheet.SchDoc'])
    assert.deepEqual(failures(result), [
        'Failed to parse project.zip (Gerber fabrication package): Layers do not close.'
    ])
})

test('EcadParserService takes an archive of 3D models as files of the design beside it', async () => {
    const models = {
        name: 'models.zip',
        buffer: FakeProjectArchives.zip({
            'part.step': 'ISO-10303-21;',
            'readme.txt': 'Placeholder.'
        })
    }

    for (const design of [
        { name: 'board.kicad_pcb', buffer: bytes(BOARD) },
        { name: 'board.json', buffer: bytes(FakeProjectArchives.circuit()) }
    ]) {
        const result = await EcadParserService.parseEntries([models, design])

        assert.equal(result.documents.length, 1)
        assert.deepEqual(failures(result), [])
        assert.deepEqual(
            result.assets.map((asset) => [asset.name, asset.data.byteLength]),
            [['models/part.step', 'ISO-10303-21;'.length]]
        )
    }
    await assert.rejects(
        EcadParserService.parseEntries([models]),
        /^Error: Failed to parse models\.zip: This archive holds no Altium/u
    )
})

test('EcadParserService hands the 3D models of an archive to its CircuitJSON files', async () => {
    const archive = FakeProjectArchives.zip({
        'board.json': FakeProjectArchives.circuit(),
        'models/good.step': 'ISO-10303-21;',
        'models/lost.step': 'ISO-10303-21; '.repeat(40)
    })
    const result = await EcadParserService.parseEntries([
        {
            name: 'project.zip',
            buffer: FakeProjectArchives.damage(archive, 'models/lost.step')
        }
    ])

    assert.deepEqual(documents(result), ['circuitjson project/board.json'])
    assert.deepEqual(
        result.assets.map((asset) => asset.name),
        ['project/models/good.step']
    )
    // A design opens without a damaged model, as with the other toolkits.
    assert.deepEqual(failures(result), [])
    assert.deepEqual(
        result.diagnostics.map(({ severity, source }) => [severity, source]),
        [['warning', 'project/models/lost.step']]
    )
})

test('EcadParserService opens an unpacked file once beside its archive', async () => {
    const files = {
        'board.json': FakeProjectArchives.circuit(),
        'board.kicad_pcb': BOARD,
        'sheet.SchDoc': SHEET
    }
    const result = await EcadParserService.parseEntries([
        {
            name: 'work\\project.zip',
            buffer: FakeProjectArchives.zip({
                ...files,
                '__MACOSX/._sheet.SchDoc': 'Placeholder.',
                '.history/sheet.SchDoc': SHEET
            })
        },
        ...Object.entries(files).map(([name, text]) => ({
            name: 'work/project/' + name,
            buffer: bytes(text)
        }))
    ])

    assert.deepEqual(documents(result).sort(), [
        'altium work/project/sheet.SchDoc',
        'circuitjson work/project/board.json',
        'kicad work/project/board.kicad_pcb'
    ])
    assert.deepEqual(failures(result), [])
})

test('EcadParserService leaves archives to a batch', () => {
    assert.throws(
        () =>
            EcadParserService.parseArrayBuffer(
                'project.zip',
                FakeProjectArchives.zip({ 'sheet.SchDoc': SHEET })
            ),
        /Unsupported ECAD file type: project\.zip/u
    )
})
