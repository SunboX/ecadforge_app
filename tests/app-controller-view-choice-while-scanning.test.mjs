import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { AppViewLocalFileBinder } from '../src/ui/AppViewLocalFileBinder.mjs'

/** File name of the made-up board. */
const BOARD = 'board.kicad_pcb'

/**
 * Promise that the test settles.
 */
class Gate {
    /** @type {Promise<void>} */
    opened

    /** @type {() => void} */
    open

    constructor() {
        this.opened = new Promise((resolve) => (this.open = resolve))
    }
}

/**
 * Event target that stands for a file input or the page.
 */
class FakeTarget {
    /** @type {Map<string, ((event: any) => any)[]>} */
    #listeners = new Map()

    /** @type {object[] | null} */
    files = null

    /** @type {string} */
    value = ''

    /**
     * @param {string} type Event type.
     * @param {(event: any) => any} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, [
            ...(this.#listeners.get(type) || []),
            listener
        ])
    }

    /**
     * @param {string} type Event type.
     * @param {object} [event] Event payload.
     * @returns {void}
     */
    fire(type, event = {}) {
        for (const listener of this.#listeners.get(type) || []) {
            void listener({ preventDefault() {}, ...event })
        }
    }
}

/**
 * View fake that takes files through the real intake of the page.
 */
class FakeView {
    fileInput = new FakeTarget()
    folderInput = new FakeTarget()
    page = new FakeTarget()

    /** @type {(viewName: string) => void} */
    choose

    /** @type {() => void} */
    goHome

    /** @type {object} */
    #windowRef

    /**
     * @param {object} windowRef Browser window fake.
     */
    constructor(windowRef) {
        this.#windowRef = windowRef
    }

    /**
     * @param {(files: File[], intake?: any) => void} callback File callback.
     * @param {object} [activity] Progress indicator.
     * @param {(messageKey: string) => void} [onFolderProblem] Problem callback.
     * @param {() => any} [onChosen] Intake callback.
     * @returns {void}
     */
    bindFileSelection(callback, activity, onFolderProblem, onChosen) {
        AppViewLocalFileBinder.bind({
            fileInput: this.fileInput,
            folderInput: this.folderInput,
            windowRef: this.#windowRef,
            activity,
            callback,
            onFolderProblem,
            onChosen
        })
    }

    /**
     * @param {(files: File[], intake?: any) => void} callback File callback.
     * @param {object} [activity] Progress indicator.
     * @param {(messageKey: string) => void} [onFolderProblem] Problem callback.
     * @param {() => any} [onChosen] Intake callback.
     * @returns {void}
     */
    bindDrop(callback, activity, onFolderProblem, onChosen) {
        AppViewLocalFileBinder.bindDrop({
            documentRef: this.page,
            activity,
            callback,
            onFolderProblem,
            onChosen
        })
    }

    /**
     * @param {(viewName: string) => void} callback View callback.
     * @returns {void}
     */
    bindViewChange(callback) {
        this.choose = callback
    }

    /**
     * @param {() => void} callback Home callback.
     * @returns {void}
     */
    bindHomeNavigation(callback) {
        this.goHome = callback
    }

    /**
     * @returns {boolean}
     */
    hasLocaleSelect() {
        return false
    }

    /**
     * @returns {void}
     */
    setStatus() {}

    /**
     * @returns {void}
     */
    render() {}
}

/**
 * Builds a file stub.
 * @param {string} name File name.
 * @returns {object}
 */
function createFile(name) {
    return { name, arrayBuffer: async () => new ArrayBuffer(8) }
}

/**
 * Starts a controller with a folder whose search waits for the test.
 * @returns {Promise<{ view: FakeView, picker: Gate, search: Gate, searching: Gate, loaded: Promise<object>, dropFolder: () => void }>}
 */
async function startSession() {
    const picker = new Gate()
    const search = new Gate()
    const searching = new Gate()
    const folder = {
        kind: 'directory',
        async *entries() {
            searching.open()
            await search.opened
            yield [
                BOARD,
                { kind: 'file', getFile: async () => createFile(BOARD) }
            ]
        }
    }
    const view = new FakeView({
        async showDirectoryPicker() {
            await picker.opened
            return folder
        }
    })
    const state = new AppState({ activeView: 'schematic', documents: [] })
    const loaded = new Promise((resolve) =>
        state.subscribe((snapshot) => {
            if (snapshot.documents.length) resolve(snapshot)
        })
    )
    const controller = new AppController({
        state,
        view,
        parser: {
            parseEntries: async () => ({
                documents: [
                    {
                        fileName: BOARD,
                        sourceFormat: 'kicad',
                        kind: 'pcb',
                        diagnostics: [],
                        pcb: {
                            boardOutline: { widthMil: 1000, heightMil: 500 }
                        },
                        bom: []
                    }
                ],
                assets: [],
                diagnostics: []
            })
        },
        analytics: { track() {} }
    })
    await controller.init()

    /**
     * Drops the folder, whose content arrives with the end of the search.
     * @returns {void}
     */
    const dropFolder = () => {
        const portions = [
            [
                {
                    isDirectory: false,
                    name: BOARD,
                    fullPath: '/project/' + BOARD,
                    file: (resolve) => resolve(createFile(BOARD))
                }
            ],
            []
        ]
        const entry = {
            isDirectory: true,
            createReader: () => ({
                readEntries: async (resolve) => {
                    searching.open()
                    await search.opened
                    resolve(portions.shift())
                }
            })
        }
        view.page.fire('drop', {
            dataTransfer: {
                types: ['Files'],
                files: [],
                items: [{ kind: 'file', webkitGetAsEntry: () => entry }]
            }
        })
    }

    return { view, picker, search, searching, loaded, dropFolder }
}

/** Ways to open a folder whose search takes a while. */
const INTAKES = {
    'a chosen folder': ({ view, picker }) => {
        picker.open()
        view.folderInput.fire('click')
    },
    'a dropped folder': ({ dropFolder }) => dropFolder(),
    'the folder that belongs to a file': ({ view, picker }) => {
        picker.open()
        view.fileInput.files = [createFile(BOARD)]
        view.fileInput.fire('change')
    }
}

for (const [name, open] of Object.entries(INTAKES)) {
    test(`a view chosen while ${name} is searched stays open`, async () => {
        const session = await startSession()
        open(session)
        await session.searching.opened

        session.view.choose('3d')
        session.search.open()

        const snapshot = await session.loaded
        assert.equal(snapshot.activeView, '3d')
        assert.equal(snapshot.documentModel.fileName, BOARD)
    })

    test(`the fitting view opens after ${name} without a choice`, async () => {
        const session = await startSession()
        session.view.choose('3d')
        open(session)
        session.search.open()

        assert.equal((await session.loaded).activeView, 'pcb')
    })
}

test('a view chosen before the folder does not count', async () => {
    const session = await startSession()
    session.view.folderInput.fire('click')

    session.view.choose('3d')
    session.picker.open()
    session.search.open()

    assert.equal((await session.loaded).activeView, 'pcb')
})

test('going home while a folder is searched forgets the chosen view', async () => {
    const session = await startSession()
    INTAKES['a chosen folder'](session)
    await session.searching.opened

    session.view.choose('3d')
    session.view.goHome()
    session.search.open()

    assert.equal((await session.loaded).activeView, 'pcb')
})
