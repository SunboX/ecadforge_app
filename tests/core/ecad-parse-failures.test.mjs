import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParseFailures } from '../../src/core/ecad/EcadParseFailures.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'

// A pointer of the kind a clone without Git LFS holds in place of the file.
const POINTER =
    'version https://git-lfs.github.com/spec/v1\n' +
    'oid sha256:' +
    '7c'.repeat(32) +
    '\nsize 61440\n'
// A web page of the kind a download link answers with instead of the file.
const PAGE =
    '<!DOCTYPE html>\n<html><head><title>Placeholder</title></head>' +
    '<body><p>Placeholder page.</p></body></html>\n'
// A sheet that holds its sheet record and one line, in text form.
const SHEET =
    '|HEADER=Schematic Document' +
    '|RECORD=31|CustomX=200|CustomY=120|VisibleGridSize=10|SnapGridSize=5' +
    '|UseCustomSheet=T|BorderOn=F|TitleBlockOn=F|CustomMarginWidth=10' +
    '|CustomXZones=6|CustomYZones=4|FontIdCount=1|Size1=10' +
    '|FontName1=Times New Roman|Bold1=F|Rotation1=0' +
    '|RECORD=13|Location.X=20|Location.Y=40|Corner.X=90|Corner.Y=40' +
    '|LineWidth=1|Color=128|IndexInSheet=1'

/**
 * Encodes text as the bytes of a file.
 * @param {string} text File text.
 * @returns {ArrayBuffer} File bytes.
 */
function bytes(text) {
    return new TextEncoder().encode(text).buffer
}

/**
 * Builds a minimal canonical document of a fake project loader.
 * @param {string} fileName Source file name.
 * @returns {object} Canonical document.
 */
function createDocument(fileName) {
    return {
        schema: 'ecad-toolkit.document.v1',
        id: 'document-' + fileName,
        modelSchema: { name: 'circuit-json', version: '0.0.575' },
        model: [],
        source: { format: 'kicad', fileName, fileType: 'test' },
        extensions: {},
        assets: [],
        diagnostics: [],
        statistics: { elementCount: 0 }
    }
}

test('EcadParseFailures names every entry a failed loader lists', () => {
    const error = Object.assign(new Error('No document could be loaded.'), {
        code: 'ERR_PROJECT_NO_DOCUMENTS',
        details: {
            diagnostics: [
                {
                    code: 'ERR_FORMAT_UNRECOGNIZED',
                    severity: 'error',
                    message: 'Reason one.',
                    source: 'folder/one.SchDoc'
                },
                {
                    code: 'ERR_FORMAT_UNRECOGNIZED',
                    severity: 'error',
                    message: 'Reason two.',
                    source: 'folder/two.PcbDoc'
                }
            ]
        }
    })

    assert.deepEqual(
        EcadParseFailures.fromError(
            ['folder/one.SchDoc', 'folder/two.PcbDoc'],
            'Altium project',
            error
        ),
        [
            {
                severity: 'error',
                fileName: 'folder/one.SchDoc',
                opened: false,
                code: 'ERR_FORMAT_UNRECOGNIZED',
                message: 'Failed to parse folder/one.SchDoc: Reason one.'
            },
            {
                severity: 'error',
                fileName: 'folder/two.PcbDoc',
                opened: false,
                code: 'ERR_FORMAT_UNRECOGNIZED',
                message: 'Failed to parse folder/two.PcbDoc: Reason two.'
            }
        ]
    )
})

test('EcadParseFailures names the first entry of a group that failed whole', () => {
    assert.deepEqual(
        EcadParseFailures.fromError(
            ['board.kicad_pcb', 'board.kicad_pro'],
            'KiCad project',
            new Error('Archive is truncated.')
        ),
        [
            {
                severity: 'error',
                fileName: 'board.kicad_pcb',
                opened: false,
                message:
                    'Failed to parse board.kicad_pcb: Archive is truncated.'
            }
        ]
    )
    assert.equal(
        EcadParseFailures.fromError([], 'Gerber package', 'odd')[0].message,
        'Failed to parse Gerber package: Unknown parser error.'
    )
})

test('EcadParseFailures names the file that an error of a whole group gives', () => {
    /**
     * Names the file of one failed group.
     * @param {string} source Source of the error.
     * @returns {string} Failure message.
     */
    const describe = (source) =>
        EcadParseFailures.fromError(
            ['board.kicad_pcb', 'cards\\backup.zip'],
            'KiCad project',
            Object.assign(new Error('Broken.'), { source })
        )[0].message

    assert.equal(
        describe('cards/backup/one.kicad_pcb'),
        'Failed to parse cards/backup/one.kicad_pcb: Broken.'
    )
    // Another format of the archive can have opened, so the part is named too.
    assert.equal(
        describe('cards/backup.zip'),
        'Failed to parse cards/backup.zip (KiCad project): Broken.'
    )
    for (const source of ['cards/other.kicad_pcb', 'element-7', '']) {
        assert.equal(
            describe(source),
            'Failed to parse board.kicad_pcb: Broken.'
        )
    }
})

test('EcadParseFailures marks files inside the archives of a group', () => {
    const row = {
        code: 'ERR_PARSE',
        severity: 'error',
        message: 'Broken.'
    }
    const marked = EcadParseFailures.fromResult(
        ['cards/backup.zip'],
        {
            diagnostics: [
                { ...row, source: 'cards/backup/one.kicad_sch' },
                { ...row, source: 'cards/backup/two.kicad_sch' },
                { ...row, source: 'cards/backup-2/one.kicad_sch' }
            ]
        },
        [createDocument('cards/backup/two.kicad_sch')]
    )

    assert.deepEqual(
        EcadParseFailures.of(marked).map((failure) => failure.fileName),
        ['cards/backup/one.kicad_sch']
    )
})

test('EcadParseFailures gives a reason that several toolkits report once', () => {
    const failure = EcadParseFailures.create('project.zip', 'Too many files.')
    const other = EcadParseFailures.create('project.zip', 'Broken.')

    assert.deepEqual(EcadParseFailures.of([failure, { ...failure }, other]), [
        failure,
        other
    ])
})

test('EcadParseFailures marks only entries that gave no document', () => {
    const rows = [
        {
            code: 'ERR_PARSE',
            severity: 'error',
            message: 'Broken.',
            source: 'cards/broken.kicad_sch'
        },
        {
            code: 'parser.recovered',
            severity: 'error',
            message: 'Recovered a record.',
            source: 'cards/good.kicad_sch'
        },
        {
            code: 'parser.note',
            severity: 'warning',
            message: 'Unusual field.',
            source: 'cards/odd.kicad_sch'
        },
        {
            code: 'conformance',
            severity: 'error',
            message: 'Element check.',
            source: 'element-7'
        }
    ]
    const marked = EcadParseFailures.fromResult(
        [
            'cards\\broken.kicad_sch',
            'cards/good.kicad_sch',
            'cards/odd.kicad_sch'
        ],
        { diagnostics: rows },
        [createDocument('cards/good.kicad_sch')]
    )

    assert.deepEqual(marked[0], {
        severity: 'error',
        fileName: 'cards/broken.kicad_sch',
        opened: false,
        code: 'ERR_PARSE',
        message: 'Failed to parse cards/broken.kicad_sch: Broken.'
    })
    assert.deepEqual(marked.slice(1), rows.slice(1))
    assert.deepEqual(
        EcadParseFailures.of(marked).map((failure) => failure.fileName),
        ['cards/broken.kicad_sch']
    )
})

test('EcadParseFailures describes the first failures and counts the rest', () => {
    const failures = ['a', 'b', 'c', 'd', 'e'].map((name) =>
        EcadParseFailures.create(name + '.SchDoc', 'Reason ' + name + '.')
    )

    assert.equal(
        EcadParseFailures.describe(failures.slice(0, 1)),
        'Failed to parse a.SchDoc: Reason a.'
    )
    assert.equal(
        EcadParseFailures.describe(failures.slice(0, 4)),
        failures
            .slice(0, 4)
            .map((failure) => failure.message)
            .join(' ')
    )
    assert.equal(
        EcadParseFailures.describe(failures),
        failures
            .slice(0, 3)
            .map((failure) => failure.message)
            .join(' ') + ' 2 more files could not be parsed.'
    )
    assert.match(
        EcadParseFailures.describe(failures, (count) => '+' + count),
        /Reason c\. \+2$/u
    )
    assert.deepEqual(EcadParseFailures.of([{ severity: 'error' }, null]), [])
})

test('EcadParserService reports a Git LFS pointer instead of an empty sheet', async () => {
    await assert.rejects(
        EcadParserService.parseEntries([
            { name: 'pointer.SchDoc', buffer: bytes(POINTER) }
        ]),
        /^Error: Failed to parse pointer\.SchDoc: This file is a Git LFS pointer, not an Altium document\. It stands for 61440 bytes/u
    )
})

test('EcadParserService opens readable files and names the unreadable ones', async () => {
    const result = await EcadParserService.parseEntries([
        { name: 'sheet.SchDoc', buffer: bytes(SHEET) },
        { name: 'pointer.SchDoc', buffer: bytes(POINTER) },
        { name: 'page.PcbDoc', buffer: bytes(PAGE) }
    ])
    const failures = EcadParseFailures.of(result.diagnostics)

    assert.deepEqual(
        result.documents.map((document) => document.source.fileName),
        ['sheet.SchDoc']
    )
    assert.deepEqual(
        failures.map(({ fileName, code }) => [fileName, code]).sort(),
        [
            ['page.PcbDoc', 'ERR_FORMAT_UNRECOGNIZED'],
            ['pointer.SchDoc', 'ERR_FORMAT_UNRECOGNIZED']
        ]
    )
    assert.match(
        failures.find(({ fileName }) => fileName === 'page.PcbDoc').message,
        /^Failed to parse page\.PcbDoc: No Altium record could be read/u
    )
})

test('EcadParserService names every unreadable file when none opens', async () => {
    const names = ['a.SchDoc', 'b.SchDoc', 'c.PcbDoc', 'd.PcbDoc', 'e.SchDoc']

    await assert.rejects(
        EcadParserService.parseEntries(
            names.map((name) => ({ name, buffer: bytes('') }))
        ),
        (error) => {
            const described = error.message.match(/Failed to parse /gu) || []
            assert.equal(described.length, 3)
            assert.match(error.message, /This file is empty/u)
            assert.match(error.message, / 2 more files could not be parsed\.$/u)
            return true
        }
    )
})
