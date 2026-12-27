import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { FakeProjectArchives } from './helpers/FakeProjectArchives.mjs'

// A pointer of the kind a clone without Git LFS holds in place of the file.
const POINTER =
    'version https://git-lfs.github.com/spec/v1\n' +
    'oid sha256:' +
    '3d'.repeat(32) +
    '\nsize 40960\n'
// A sheet that holds its sheet record and one line, in text form.
const SHEET =
    '|HEADER=Schematic Document' +
    '|RECORD=31|CustomX=200|CustomY=120|VisibleGridSize=10|SnapGridSize=5' +
    '|UseCustomSheet=T|BorderOn=F|TitleBlockOn=F|CustomMarginWidth=10' +
    '|CustomXZones=6|CustomYZones=4|FontIdCount=1|Size1=10' +
    '|FontName1=Times New Roman|Bold1=F|Rotation1=0' +
    '|RECORD=13|Location.X=20|Location.Y=40|Corner.X=90|Corner.Y=40' +
    '|LineWidth=1|Color=128|IndexInSheet=1'
// A KiCad sheet without content, and one whose list is never closed.
const CARD = '(kicad_sch (version 20231120) (generator "made") (paper "A4"))'
const BROKEN_CARD = '(kicad_sch (version 20231120'
const LOADED_WITH_FAILURES =
    'Design loaded locally, but these files could not be opened: '

/**
 * View double that hands chosen files to the controller.
 */
class FakeView {
    /** @type {((files: object[]) => void | Promise<void>) | null} */
    #fileSelectionCallback = null

    /**
     * @param {(files: object[]) => void | Promise<void>} callback File callback.
     * @returns {void}
     */
    bindFileSelection(callback) {
        this.#fileSelectionCallback = callback
    }

    /** @returns {void} */
    bindDrop() {}

    /** @returns {void} */
    bindViewChange() {}

    /** @returns {void} */
    bindLocalOpen() {}

    /** @returns {void} */
    bindGitHubOpen() {}

    /** @returns {void} */
    bindPcbStylerClick() {}

    /** @returns {void} */
    setPcbStylerLink() {}

    /** @returns {boolean} */
    hasLocaleSelect() {
        return false
    }

    /** @returns {void} */
    setStatus() {}

    /** @returns {void} */
    render() {}

    /**
     * Chooses files as the file dialog would.
     * @param {object[]} files Chosen files.
     * @returns {Promise<void>}
     */
    async chooseFiles(files) {
        await this.#fileSelectionCallback?.(files)
    }
}

/**
 * File double with invented content.
 */
class FakeFile {
    /** @type {string} */
    name

    /** @type {string} */
    webkitRelativePath = ''

    /** @type {string | ArrayBuffer} */
    #content

    /**
     * @param {string} name File name.
     * @param {string | ArrayBuffer} content File text or bytes.
     * @param {string} [relativePath] Path inside a chosen folder.
     */
    constructor(name, content, relativePath = '') {
        this.name = name
        this.#content = content
        this.webkitRelativePath = relativePath
    }

    /** @returns {Promise<ArrayBuffer>} */
    async arrayBuffer() {
        return typeof this.#content === 'string'
            ? new TextEncoder().encode(this.#content).buffer
            : this.#content.slice(0)
    }
}

/**
 * Creates a controller that parses with the installed toolkits.
 * @param {Record<string, any>} [dependencies] Further dependencies.
 * @returns {Promise<{ state: AppState, view: FakeView }>} Started controller parts.
 */
async function startController(dependencies = {}) {
    const state = new AppState()
    const view = new FakeView()
    const controller = new AppController({
        state,
        view,
        analytics: { track() {} },
        ...dependencies
    })
    await controller.init()
    return { state, view }
}

test('AppController opens readable files and keeps naming the unreadable one', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([
        new FakeFile('sheet.SchDoc', SHEET),
        new FakeFile('pointer.SchDoc', POINTER)
    ])
    const snapshot = state.getSnapshot()

    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.parseStatus, 'error')
    assert.equal(
        snapshot.statusMessage.startsWith(
            LOADED_WITH_FAILURES +
                'Failed to parse pointer.SchDoc: This file is a Git LFS pointer'
        ),
        true
    )
})

test('AppController opens a folder and names every file in it that did not open', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([
        new FakeFile('sheet.SchDoc', SHEET, 'board/sheets/sheet.SchDoc'),
        new FakeFile('pointer.PcbDoc', POINTER, 'board/sheets/pointer.PcbDoc'),
        new FakeFile('card.kicad_sch', CARD, 'board/cards/card.kicad_sch'),
        new FakeFile(
            'broken.kicad_sch',
            BROKEN_CARD,
            'board/cards/broken.kicad_sch'
        )
    ])
    const snapshot = state.getSnapshot()
    const named = snapshot.statusMessage.match(/Failed to parse [^:]+/gu)

    assert.equal(snapshot.documents.length, 2)
    assert.equal(snapshot.parseStatus, 'error')
    assert.equal(snapshot.statusMessage.startsWith(LOADED_WITH_FAILURES), true)
    assert.deepEqual(named.sort(), [
        'Failed to parse board/cards/broken.kicad_sch',
        'Failed to parse board/sheets/pointer.PcbDoc'
    ])
})

test('AppController opens an archive and names every file in it that did not open', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([
        new FakeFile(
            'project.zip',
            FakeProjectArchives.zip({
                'altium/pointer.PcbDoc': POINTER,
                'altium/sheet.SchDoc': SHEET,
                'altium/z.PrjPcb': FakeProjectArchives.PROJECT,
                'cards/broken.kicad_sch': BROKEN_CARD
            })
        )
    ])
    const snapshot = state.getSnapshot()

    assert.equal(snapshot.activeView, 'schematic')
    assert.equal(snapshot.activeFileName, 'project/altium/sheet.SchDoc')
    assert.equal(snapshot.parseStatus, 'error')
    assert.ok(snapshot.statusMessage.startsWith(LOADED_WITH_FAILURES))
    assert.deepEqual(
        snapshot.statusMessage.match(/Failed to parse [^:]+/gu).sort(),
        [
            'Failed to parse project/altium/pointer.PcbDoc',
            'Failed to parse project/cards/broken.kicad_sch'
        ]
    )
})

test('AppController reports an archive without a design over an open document', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([
        new FakeFile(
            'project.zip',
            FakeProjectArchives.zip({ 'sheet.SchDoc': SHEET })
        )
    ])
    assert.equal(state.getSnapshot().parseStatus, 'ready')
    assert.equal(state.getSnapshot().activeFileName, 'project/sheet.SchDoc')

    await view.chooseFiles([
        new FakeFile(
            'notes.zip',
            FakeProjectArchives.zip({ 'readme.txt': 'Placeholder.' })
        )
    ])
    const snapshot = state.getSnapshot()

    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.parseStatus, 'error')
    assert.equal(
        snapshot.statusMessage,
        'Failed to parse notes.zip: This archive holds no Altium, KiCad, Gerber, or CircuitJSON document.'
    )
})

test('AppController reports an unreadable file instead of an empty sheet', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([new FakeFile('pointer.PcbDoc', POINTER)])
    const snapshot = state.getSnapshot()

    assert.equal(snapshot.documents.length, 0)
    assert.equal(snapshot.parseStatus, 'error')
    assert.match(
        snapshot.statusMessage,
        /^Failed to parse pointer\.PcbDoc: This file is a Git LFS pointer, not an Altium document\. It stands for 40960 bytes/u
    )
})

test('AppController reports an unreadable file over an open document', async () => {
    const { state, view } = await startController()

    await view.chooseFiles([new FakeFile('sheet.SchDoc', SHEET)])
    assert.equal(state.getSnapshot().parseStatus, 'ready')
    assert.match(state.getSnapshot().statusMessage, /^Design loaded locally\./u)

    await view.chooseFiles([new FakeFile('empty.SchDoc', '')])
    const snapshot = state.getSnapshot()

    assert.equal(snapshot.documents.length, 1)
    assert.equal(snapshot.parseStatus, 'error')
    assert.equal(
        snapshot.statusMessage,
        'Failed to parse empty.SchDoc: This file is empty, so it holds no Altium document.'
    )
})

test('AppController names failures in the language of the page', async () => {
    const texts = {
        'status.loaded': 'Loaded in the page language.',
        'status.loadedWithFailures': 'Loaded, but not these files:',
        'status.moreFailures': 'And {count} more.'
    }
    const { state, view } = await startController({
        i18n: { translate: (key) => texts[key] || key }
    })

    await view.chooseFiles([
        new FakeFile('sheet.SchDoc', SHEET),
        ...['a', 'b', 'c', 'd', 'e'].map(
            (name) => new FakeFile(name + '.SchDoc', '')
        )
    ])
    const { parseStatus, statusMessage } = state.getSnapshot()

    assert.equal(parseStatus, 'error')
    assert.match(
        statusMessage,
        /^Loaded, but not these files: Failed to parse /u
    )
    assert.equal(statusMessage.match(/Failed to parse /gu).length, 3)
    assert.match(statusMessage, / And 2 more\.$/u)
})

test('AppController reports a Git LFS pointer behind a GitHub address', async () => {
    const fetched = []
    const { state } = await startController({
        fetcher: async (url) => {
            fetched.push(String(url))
            return String(url).endsWith('.SchDoc')
                ? new Response(POINTER, { status: 200 })
                : new Response('missing', { status: 404 })
        },
        startupSource: {
            type: 'url',
            url: 'https://github.com/example-owner/example-board/blob/main/hardware/sheet.SchDoc'
        }
    })
    const snapshot = state.getSnapshot()

    // The host answers with the pointer again when it does not hold the file.
    assert.deepEqual(fetched, [
        'https://raw.githubusercontent.com/example-owner/example-board/main/hardware/sheet.SchDoc',
        'https://media.githubusercontent.com/media/example-owner/example-board/main/hardware/sheet.SchDoc'
    ])
    assert.equal(snapshot.documents.length, 0)
    assert.equal(snapshot.parseStatus, 'error')
    assert.match(
        snapshot.statusMessage,
        /^Failed to parse sheet\.SchDoc: This file is a Git LFS pointer/u
    )
})

/**
 * Opens a GitHub folder whose first sheet is readable and whose project files
 * follow after the first paint.
 * @param {{ name: string, text: string }[]} head Project entries of both batches.
 * @param {{ name: string, text: string }[]} later Entries of the later batch.
 * @returns {Promise<{ first: object, after: object }>} State after each batch.
 */
async function openGitHubFolder(head, later) {
    const entry = ({ name, text }) => ({
        name,
        buffer: new TextEncoder().encode(text).buffer
    })
    const idleCallbacks = []
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    globalThis.requestIdleCallback = (callback) => idleCallbacks.push(callback)
    try {
        const { state } = await startController({
            githubSourceLoader: {
                async loadUrl() {
                    return {
                        sourceType: 'github',
                        formatFamily: 'altium',
                        entries: [
                            ...head,
                            { name: 'Main.SchDoc', text: SHEET }
                        ].map(entry),
                        deferredSource: Promise.resolve({
                            entries: [...head, ...later].map(entry),
                            assets: [],
                            modelReferences: [],
                            includeDeferredAssets: true
                        })
                    }
                }
            },
            startupSource: {
                type: 'url',
                url: 'https://github.com/example-owner/example-board/tree/main/hardware',
                document: 'Main.SchDoc'
            }
        })
        const first = state.getSnapshot()
        await idleCallbacks[0]({ didTimeout: false, timeRemaining: () => 50 })
        await new Promise((resolve) => setTimeout(resolve, 0))
        return { first, after: state.getSnapshot() }
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }
}

test('AppController names later GitHub files that did not open over the first sheet', async () => {
    const { first, after } = await openGitHubFolder(
        [],
        [
            { name: 'Other.SchDoc', text: POINTER },
            { name: 'Board.PcbDoc', text: '' }
        ]
    )

    assert.equal(first.parseStatus, 'ready')
    assert.equal(after.documents.length, 1)
    assert.equal(after.activeFileName, 'Main.SchDoc')
    assert.equal(after.parseStatus, 'error')
    assert.deepEqual(
        after.statusMessage.match(/Failed to parse [^:]+/gu).sort(),
        ['Failed to parse Board.PcbDoc', 'Failed to parse Other.SchDoc']
    )
})

test('AppController names later GitHub files that did not open beside a project', async () => {
    const project =
        '[Design]\nVersion=1.0\n' +
        '[Document1]\nDocumentPath=Main.SchDoc\n' +
        '[Document2]\nDocumentPath=Other.SchDoc\n'
    const { first, after } = await openGitHubFolder(
        [{ name: 'Made.PrjPcb', text: project }],
        [{ name: 'Other.SchDoc', text: POINTER }]
    )

    assert.equal(first.parseStatus, 'ready')
    assert.equal(after.documents.length, first.documents.length)
    assert.equal(after.parseStatus, 'error')
    assert.equal(
        after.statusMessage.startsWith(
            LOADED_WITH_FAILURES +
                'Failed to parse Other.SchDoc: This file is a Git LFS pointer'
        ),
        true
    )
})
