import assert from 'node:assert/strict'
import test from 'node:test'
import { OpenedFiles } from '../../src/core/OpenedFiles.mjs'

/**
 * Builds the entry of an open document.
 * @param {string} fileName Path of its file.
 * @param {number | undefined} opening Step in which it was opened.
 * @param {string} kind Kind of the document.
 * @returns {{ id: string, documentModel: object, opening?: number }}
 */
function entry(fileName, opening, kind = 'pcb') {
    return { id: fileName, documentModel: { fileName, kind }, opening }
}

/**
 * Builds a companion file.
 * @param {string} relativePath Path of the file.
 * @param {...number} openings Steps in which it was opened.
 * @returns {{ relativePath: string, openings: number[] }}
 */
function file(relativePath, ...openings) {
    return { relativePath, openings }
}

/**
 * Names the files that a document may use, with their steps.
 * @param {object} snapshot App state.
 * @param {object | null} documentModel Document.
 * @returns {string[]}
 */
function assets(snapshot, documentModel) {
    return OpenedFiles.assetsOf(snapshot, documentModel).map(
        ({ relativePath, openings = [] }) =>
            [relativePath, ...openings].join(' ')
    )
}

/**
 * Names the documents that show the design of a document.
 * @param {object} snapshot App state.
 * @param {object | null} documentModel Document.
 * @returns {string[]}
 */
function documents(snapshot, documentModel) {
    return OpenedFiles.documentsOf(snapshot, documentModel).map(({ id }) => id)
}

test('files belong to the boards that they were opened with', () => {
    const first = entry('first.PcbDoc', 1)
    const second = entry('second.PcbDoc', 2)
    const snapshot = {
        documents: [first, second],
        sessionAssets: [
            file('a.step', 1),
            file('b.step', 2),
            file('both.step', 1, 2),
            file('folder.step', 3)
        ]
    }

    assert.deepEqual(assets(snapshot, first.documentModel), [
        'a.step 1',
        'both.step 1 2',
        'folder.step 3'
    ])
    assert.deepEqual(assets(snapshot, second.documentModel), [
        'b.step 2',
        'both.step 1 2',
        'folder.step 3'
    ])
})

test('the file next to a board comes first, others keep their order', () => {
    const board = entry('project\\two\\board.kicad_pcb', 1)
    const snapshot = {
        documents: [entry('project/one/board.kicad_pcb', 1), board],
        sessionAssets: [
            file('other/body.step', 1),
            file('project/one/body.step', 1),
            file('project/body.step', 1),
            file('project/two/body.step', 1),
            file('project/two/3d/body.step', 1),
            file('project/twofold/body.step', 1)
        ]
    }

    assert.deepEqual(assets(snapshot, board.documentModel), [
        'project/two/body.step 1',
        'project/two/3d/body.step 1',
        'project/one/body.step 1',
        'project/body.step 1',
        'project/twofold/body.step 1',
        'other/body.step 1'
    ])
})

test('a file of the board replaces a shared one with the same path', () => {
    const board = entry('board.PcbDoc', 2)
    const snapshot = {
        documents: [board],
        sessionAssets: [
            file('3d/body.step', 1),
            file('3d/BODY.step', 1),
            file('3d\\body.step', 2)
        ]
    }

    assert.deepEqual(assets(snapshot, board.documentModel), [
        '3d\\body.step 2',
        '3d/BODY.step 1'
    ])
})

test('a library of footprints does not keep files for itself', () => {
    const board = entry('board.PcbDoc', 1)
    const library = {
        id: 'parts.PcbLib',
        documentModel: {
            fileName: 'parts.PcbLib',
            source: { format: 'altium' },
            pcb: {},
            extensions: { altium: { kind: 'pcb-library' } }
        },
        opening: 2
    }
    const snapshot = {
        documents: [board, library],
        sessionAssets: [file('body.step', 2)]
    }

    assert.deepEqual(assets(snapshot, board.documentModel), ['body.step 2'])
    assert.deepEqual(documents(snapshot, board.documentModel), [
        'board.PcbDoc',
        'parts.PcbLib'
    ])
})

test('files and documents without a step serve every board', () => {
    const board = entry('board.PcbDoc', 1)
    const unknown = entry('unknown.PcbDoc')
    const snapshot = {
        documents: [unknown, board],
        sessionAssets: [{ relativePath: 'body.step' }, file('own.step', 1)]
    }

    assert.deepEqual(assets(snapshot, board.documentModel), [
        'own.step 1',
        'body.step'
    ])
    assert.deepEqual(assets(snapshot, unknown.documentModel), [
        'body.step',
        'own.step 1'
    ])
    assert.deepEqual(documents(snapshot, board.documentModel), [
        'board.PcbDoc',
        'unknown.PcbDoc'
    ])
})

test('sheets belong to the boards that they were opened with', () => {
    const first = entry('one/board.kicad_pcb', 1)
    const second = entry('two/board.kicad_pcb', 2)
    const own = entry('two/board.kicad_sch', 2, 'schematic')
    const single = entry('single.kicad_sch', 3, 'schematic')
    const snapshot = {
        documents: [
            first,
            entry('one/board.kicad_sch', 1, 'schematic'),
            single,
            entry('two/sub/part.kicad_sch', 2, 'schematic'),
            own,
            second
        ],
        sessionAssets: [file('body.step', 1), file('body.step', 2)]
    }

    assert.deepEqual(documents(snapshot, second.documentModel), [
        'two/sub/part.kicad_sch',
        'two/board.kicad_sch',
        'two/board.kicad_pcb',
        'single.kicad_sch'
    ])
    assert.deepEqual(assets(snapshot, own.documentModel), ['body.step 2'])
    // Nobody can tell which board a sheet opened on its own belongs to.
    assert.equal(documents(snapshot, single.documentModel).length, 6)
    assert.equal(assets(snapshot, single.documentModel).length, 2)
})

test('a session without entries has nothing to list', () => {
    assert.deepEqual(OpenedFiles.assetsOf({}, null), [])
    assert.deepEqual(OpenedFiles.documentsOf({}, undefined), [])
})

test('a document that is not open gets every file', () => {
    const snapshot = {
        documents: [entry('board.PcbDoc', 1)],
        sessionAssets: [file('a.step', 1), file('b.step', 2)]
    }

    assert.deepEqual(assets(snapshot, { fileName: 'other.PcbDoc' }), [
        'a.step 1',
        'b.step 2'
    ])
    assert.deepEqual(assets(snapshot, null), ['a.step 1', 'b.step 2'])
})
