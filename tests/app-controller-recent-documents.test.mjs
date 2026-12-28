import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'

/**
 * View fake that hands the bound callbacks to the test.
 */
class FakeView {
    /** @type {{ [name: string]: (value?: any) => any }} */
    #callbacks = {}

    /**
     * @param {(files: File[]) => Promise<void>} callback File callback.
     * @returns {void}
     */
    bindFileSelection(callback) {
        this.#callbacks.files = callback
    }

    /**
     * @returns {void}
     */
    bindDrop() {}

    /**
     * @param {(viewName: string) => void} callback View callback.
     * @returns {void}
     */
    bindViewChange(callback) {
        this.#callbacks.view = callback
    }

    /**
     * @param {(documentId: string) => void} callback Document callback.
     * @returns {void}
     */
    bindDocumentSelection(callback) {
        this.#callbacks.document = callback
    }

    /**
     * @param {(change: { documentId: string, componentKey: string, source: string }) => void} callback Part callback.
     * @returns {void}
     */
    bindPcbComponentSelectionChange(callback) {
        this.#callbacks.part = callback
    }

    /**
     * @param {(url: string) => Promise<void>} callback Git URL callback.
     * @returns {void}
     */
    bindGitHubOpen(callback) {
        this.#callbacks.gitHub = callback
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

    /**
     * Acts like one user input.
     * @param {'files' | 'view' | 'document' | 'part' | 'gitHub'} name Input name.
     * @param {any} value Input value.
     * @returns {any}
     */
    use(name, value) {
        return this.#callbacks[name](value)
    }
}

/**
 * Running app without a page, driven by what a user does.
 */
class Session {
    /** @type {AppState} */
    #state = new AppState()

    /** @type {FakeView} */
    #view = new FakeView()

    /** @type {object[]} */
    #parsed = []

    /**
     * Starts an app and opens the first documents.
     * @param {object[]} documents Documents of the first file.
     * @returns {Promise<Session>}
     */
    static async start(documents) {
        const session = new Session()
        await new AppController({
            state: session.#state,
            view: session.#view,
            parser: {
                parseEntries: () => ({
                    documents: session.#parsed,
                    assets: []
                })
            },
            githubSourceLoader: {
                loadUrl: async () => ({
                    formatFamily: 'kicad',
                    entries: [{ name: 'first', buffer: new ArrayBuffer(1) }],
                    deferredSource: Promise.resolve({
                        entries: [{ name: 'rest', buffer: new ArrayBuffer(1) }]
                    })
                })
            },
            analytics: { track() {} }
        }).init()
        await session.open(...documents)
        return session
    }

    /**
     * Opens one more file with the given documents.
     * @param {...object} documents Documents of the file.
     * @returns {Promise<void>}
     */
    async open(...documents) {
        this.#parsed = documents
        await this.#view.use('files', [
            { name: 'any.zip', arrayBuffer: async () => new ArrayBuffer(1) }
        ])
    }

    /**
     * Opens a Git project whose second part arrives while the browser rests.
     * @param {object[]} first Documents that open at once.
     * @returns {Promise<(rest: object[]) => Promise<void>>} Lets the second part arrive.
     */
    async openGitProject(first) {
        const own = Object.getOwnPropertyDescriptor(
            globalThis,
            'requestIdleCallback'
        )
        let whenIdle
        globalThis.requestIdleCallback = (callback) => (whenIdle = callback)
        try {
            this.#parsed = first
            await this.#view.use('gitHub', 'https://example.test/project')
        } finally {
            delete globalThis.requestIdleCallback
            if (own) {
                Object.defineProperty(globalThis, 'requestIdleCallback', own)
            }
        }
        return async (rest) => {
            this.#parsed = rest
            await whenIdle()
        }
    }

    /**
     * Clicks a view tab.
     * @param {string} viewName View name.
     * @returns {string} File name of the document that comes up.
     */
    tab(viewName) {
        this.#view.use('view', viewName)
        return this.shown
    }

    /**
     * Clicks a document in the sidebar.
     * @param {string} fileName File name.
     * @returns {void}
     */
    pick(fileName) {
        this.#view.use('document', this.#entry(fileName).id)
    }

    /**
     * Selects a part of a document.
     * @param {string} fileName File name.
     * @param {string} componentKey Part.
     * @returns {void}
     */
    selectPart(fileName, componentKey) {
        this.#view.use('part', {
            documentId: this.#entry(fileName).id,
            componentKey,
            source: 'schematic'
        })
    }

    /**
     * Tells which part of a document is selected.
     * @param {string} fileName File name.
     * @returns {string | undefined} Part.
     */
    selectedPart(fileName) {
        return this.#state.getSnapshot().selectedPcbComponents[
            this.#entry(fileName).id
        ]
    }

    /**
     * @returns {string} File name of the open document.
     */
    get shown() {
        return this.#state.getSnapshot().activeFileName
    }

    /**
     * Finds an open document.
     * @param {string} fileName File name.
     * @returns {{ id: string, documentModel: object }}
     */
    #entry(fileName) {
        return this.#state
            .getSnapshot()
            .documents.find(
                (entry) => entry.documentModel.fileName === fileName
            )
    }
}

/**
 * Builds a sheet stub.
 * @param {string} fileName File name.
 * @param {string[]} [parts] Designators.
 * @returns {object}
 */
function sheet(fileName, parts = []) {
    return {
        fileName,
        kind: 'schematic',
        diagnostics: [],
        schematic: {
            sheet: { width: 200, height: 100 },
            components: parts.map((designator) => ({ designator })),
            pins: [],
            ports: [],
            nets: []
        },
        bom: []
    }
}

/**
 * Builds a board stub.
 * @param {string} fileName File name.
 * @param {string[]} [parts] Designators.
 * @returns {object}
 */
function board(fileName, parts = []) {
    return {
        fileName,
        kind: 'pcb',
        diagnostics: [],
        pcb: {
            boardOutline: { widthMil: 1000, heightMil: 500 },
            components: parts.map((designator) => ({ designator }))
        },
        bom: []
    }
}

for (const viewName of ['pcb', '3d']) {
    test(`a board opened behind a sheet comes up in the next view: ${viewName}`, async () => {
        const session = await Session.start([
            sheet('sheet.kicad_sch'),
            board('one.kicad_pcb')
        ])
        session.tab('schematic')

        await session.open(board('deep/folder/two.kicad_pcb'))

        assert.equal(session.shown, 'sheet.kicad_sch')
        assert.equal(session.tab(viewName), 'deep/folder/two.kicad_pcb')
    })
}

test('a sheet opened behind a board comes up in the schematic view', async () => {
    const session = await Session.start([
        sheet('one.kicad_sch'),
        board('board.kicad_pcb')
    ])
    session.tab('pcb')

    await session.open(sheet('two.kicad_sch'))

    assert.equal(session.shown, 'board.kicad_pcb')
    assert.equal(session.tab('schematic'), 'two.kicad_sch')
})

test('after a second project opened, its other document comes up too', async () => {
    const session = await Session.start([
        board('first/one.kicad_pcb'),
        sheet('first/one.kicad_sch')
    ])
    session.tab('pcb')
    session.tab('schematic')

    await session.open(
        sheet('second/two.kicad_sch'),
        board('second/two.kicad_pcb')
    )

    assert.equal(session.shown, 'second/two.kicad_sch')
    assert.equal(session.tab('pcb'), 'second/two.kicad_pcb')
    assert.equal(session.tab('schematic'), 'second/two.kicad_sch')
})

test('a view comes back with the document it showed last', async () => {
    const session = await Session.start([
        sheet('sheet.kicad_sch'),
        board('one.kicad_pcb'),
        board('two.kicad_pcb')
    ])
    await session.open(board('three.kicad_pcb'))

    for (const fileName of [
        'two.kicad_pcb',
        'three.kicad_pcb',
        'one.kicad_pcb'
    ]) {
        session.pick(fileName)
        assert.equal(session.tab('schematic'), 'sheet.kicad_sch')
        assert.equal(session.tab('3d'), fileName)
    }
})

test('the board opened last comes up when several wait behind a sheet', async () => {
    const session = await Session.start([sheet('sheet.kicad_sch', ['R1'])])

    await session.open(board('one.kicad_pcb', ['R1']))
    await session.open(board('two.kicad_pcb'))
    session.selectPart('sheet.kicad_sch', 'R1')

    assert.equal(session.tab('pcb'), 'two.kicad_pcb')
})

test('a selected part leads to a new board first and then to its own', async () => {
    const session = await Session.start([
        sheet('sheet.kicad_sch', ['R1']),
        board('other.kicad_pcb'),
        board('own.kicad_pcb', ['R1'])
    ])
    session.tab('schematic')
    session.selectPart('sheet.kicad_sch', 'R1')
    assert.equal(session.tab('pcb'), 'own.kicad_pcb')
    session.tab('schematic')

    await session.open(board('new.kicad_pcb'))

    assert.equal(session.tab('pcb'), 'new.kicad_pcb')
    session.tab('schematic')
    assert.equal(session.tab('pcb'), 'own.kicad_pcb')
})

test('of several new sheets the one with the selected part comes up', async () => {
    const session = await Session.start([board('board.kicad_pcb', ['U7'])])
    session.selectPart('board.kicad_pcb', 'U7')

    await session.open(
        sheet('main.kicad_sch', ['U1']),
        sheet('part/power.kicad_sch', ['U7'])
    )

    assert.equal(session.tab('schematic'), 'part/power.kicad_sch')
})

test('of a new project the design comes up before its libraries', async () => {
    const session = await Session.start([
        sheet('sheet.kicad_sch'),
        board('one.kicad_pcb')
    ])
    session.tab('schematic')

    await session.open(
        { ...board('new/parts.PcbLib'), kind: 'pcb-library' },
        board('new/copies/two.kicad_pcb'),
        board('new/two.kicad_pcb')
    )

    assert.equal(session.tab('pcb'), 'new/two.kicad_pcb')
})

test('the rest of a project does not take the place of the shown board', async () => {
    const session = await Session.start([])
    const release = await session.openGitProject([
        sheet('project/main.kicad_sch'),
        board('project/boards/main.kicad_pcb')
    ])
    session.tab('pcb')
    session.tab('schematic')

    await release([board('project/other.kicad_pcb')])

    assert.equal(session.tab('pcb'), 'project/boards/main.kicad_pcb')
})

test('the rest of a project counts as opened with its first part', async () => {
    const session = await Session.start([board('local.kicad_pcb')])
    const release = await session.openGitProject([
        sheet('project/main.kicad_sch')
    ])

    await release([board('project/main.kicad_pcb')])

    assert.equal(session.shown, 'project/main.kicad_sch')
    assert.equal(session.tab('pcb'), 'project/main.kicad_pcb')
})

test('a board opened while a project still loads is the last one', async () => {
    const session = await Session.start([])
    const release = await session.openGitProject([
        sheet('project/main.kicad_sch')
    ])
    await session.open(board('local.kicad_pcb'))

    await release([board('project/main.kicad_pcb')])

    assert.equal(session.shown, 'project/main.kicad_sch')
    assert.equal(session.tab('pcb'), 'local.kicad_pcb')
})

test('the rest of a project takes over the selected part', async () => {
    const session = await Session.start([])
    const release = await session.openGitProject([
        sheet('project/main.kicad_sch', ['R1', 'R2'])
    ])
    session.selectPart('project/main.kicad_sch', 'R2')

    await release([board('project/main.kicad_pcb', ['R1', 'R2'])])

    assert.equal(session.selectedPart('project/main.kicad_pcb'), 'R2')
})

test('a file opened on its own starts without a selection', async () => {
    const session = await Session.start([sheet('first.kicad_sch', ['R1'])])
    session.selectPart('first.kicad_sch', 'R1')

    await session.open(board('second.kicad_pcb', ['R1']))

    assert.equal(session.selectedPart('second.kicad_pcb'), undefined)
    assert.equal(session.selectedPart('first.kicad_sch'), 'R1')
})
