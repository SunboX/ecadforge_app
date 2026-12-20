import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewLocalFileBinder } from '../../src/ui/AppViewLocalFileBinder.mjs'

/**
 * Minimal browser File fake for local input binding tests.
 */
class FakeFile {
    /** @type {string} */
    name

    /** @type {string} */
    webkitRelativePath

    /**
     * @param {string} name File name.
     * @param {string} [relativePath] Browser relative path.
     */
    constructor(name, relativePath = '') {
        this.name = name
        this.webkitRelativePath = relativePath
    }

    /**
     * @returns {Promise<ArrayBuffer>}
     */
    async arrayBuffer() {
        return new TextEncoder().encode(this.name).buffer
    }
}

/**
 * Minimal FileSystemFileHandle fake.
 */
class FakeFileHandle {
    /** @type {'file'} */
    kind

    /** @type {string} */
    name

    /**
     * @param {string} name File name.
     */
    constructor(name) {
        this.kind = 'file'
        this.name = name
    }

    /**
     * @returns {Promise<FakeFile>}
     */
    async getFile() {
        return new FakeFile(this.name)
    }
}

/**
 * Minimal FileSystemDirectoryHandle fake.
 */
class FakeDirectoryHandle {
    /** @type {'directory'} */
    kind

    /** @type {string} */
    name

    /** @type {(FakeDirectoryHandle | FakeFileHandle)[]} */
    #children

    /**
     * @param {string} name Directory name.
     * @param {(FakeDirectoryHandle | FakeFileHandle)[]} children Entries.
     */
    constructor(name, children = []) {
        this.kind = 'directory'
        this.name = name
        this.#children = children
    }

    /**
     * @returns {AsyncGenerator<[string, FakeDirectoryHandle | FakeFileHandle]>}
     */
    async *entries() {
        for (const child of this.#children) {
            yield [child.name, child]
        }
    }
}

/**
 * FileSystemDirectoryHandle fake for a folder that vanished after it was
 * chosen, so listing it fails.
 */
class VanishedDirectoryHandle extends FakeDirectoryHandle {
    /**
     * @returns {AsyncGenerator<never>}
     */
    async *entries() {
        throw new DOMException(
            'A requested file or directory could not be found at the time an operation was processed.',
            'NotFoundError'
        )
    }
}

/**
 * Minimal event target for input binding tests.
 */
class FakeInput {
    /** @type {Map<string, Set<(event: any) => void | Promise<void>>>} */
    #listeners

    constructor() {
        this.#listeners = new Map()
        this.files = null
        this.value = ''
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void | Promise<void>} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) {
            this.#listeners.set(type, new Set())
        }
        this.#listeners.get(type)?.add(listener)
    }

    /**
     * @param {string} type Event type.
     * @param {Record<string, any>} [event] Event payload.
     * @returns {Promise<Record<string, any>>}
     */
    async dispatch(type, event = {}) {
        const payload = {
            type,
            defaultPrevented: false,
            preventDefault() {
                this.defaultPrevented = true
            },
            ...event
        }

        for (const listener of this.#listeners.get(type) || []) {
            await listener(payload)
        }

        return payload
    }
}

/**
 * Verifies Chrome-capable folder opens use the browser directory picker API
 * instead of the upload-style webkitdirectory input dialog.
 */
test('AppViewLocalFileBinder uses directory handles for folder clicks when available', async () => {
    const folderInput = new FakeInput()
    const projectDirectory = new FakeDirectoryHandle('Project', [
        new FakeFileHandle('demo.kicad_pro'),
        new FakeDirectoryHandle('models', [new FakeFileHandle('body.step')])
    ])
    const received = []

    AppViewLocalFileBinder.bind({
        folderInput,
        windowRef: {
            async showDirectoryPicker() {
                return projectDirectory
            }
        },
        callback(files) {
            received.push(files)
        }
    })

    const clickEvent = await folderInput.dispatch('click')

    assert.equal(clickEvent.defaultPrevented, true)
    assert.deepEqual(
        received[0].map((file) => file.webkitRelativePath || file.name),
        ['demo.kicad_pro', 'models/body.step']
    )
})

/**
 * Verifies browsers without directory handles still use the existing hidden
 * folder input fallback.
 */
test('AppViewLocalFileBinder keeps folder input fallback without directory handles', async () => {
    const folderInput = new FakeInput()
    const pickedFiles = [
        new FakeFile('demo.kicad_pro', 'Project/demo.kicad_pro')
    ]
    const received = []

    AppViewLocalFileBinder.bind({
        folderInput,
        windowRef: {},
        callback(files) {
            received.push(files)
        }
    })

    const clickEvent = await folderInput.dispatch('click')
    folderInput.files = pickedFiles
    folderInput.value = 'filled'
    await folderInput.dispatch('change')

    assert.equal(clickEvent.defaultPrevented, false)
    assert.deepEqual(received, [pickedFiles])
    assert.equal(folderInput.value, '')
})

/**
 * Binds a folder input and records what it opens and what it reports.
 * @param {object} windowRef Browser window fake.
 * @returns {{ folderInput: FakeInput, opened: any[][], reported: string[] }}
 */
function bindFolderInput(windowRef) {
    const folderInput = new FakeInput()
    const opened = []
    const reported = []

    AppViewLocalFileBinder.bind({
        folderInput,
        windowRef,
        callback(files) {
            opened.push(files)
        },
        onFolderProblem(messageKey) {
            reported.push(messageKey)
        }
    })

    return { folderInput, opened, reported }
}

/**
 * Verifies a chosen folder without supported files names the reason instead
 * of doing nothing.
 */
test('AppViewLocalFileBinder reports a chosen folder without supported files', async () => {
    const folder = new FakeDirectoryHandle('Notes', [
        new FakeFileHandle('notes.txt'),
        new FakeDirectoryHandle('photos', [new FakeFileHandle('board.jpg')])
    ])
    const { folderInput, opened, reported } = bindFolderInput({
        showDirectoryPicker: async () => folder
    })

    await folderInput.dispatch('click')

    assert.deepEqual(opened, [])
    assert.deepEqual(reported, ['status.folderNoSupportedFiles'])
})

/**
 * Verifies a folder that fails while it is searched is reported, and that the
 * failure does not escape the click handler.
 */
test('AppViewLocalFileBinder reports a folder that cannot be read', async () => {
    const vanishedFolder = new VanishedDirectoryHandle('Project')
    const unreadableFile = new FakeFileHandle('demo.kicad_sch')
    unreadableFile.getFile = async () => {
        throw new DOMException(
            'The requested file could not be read.',
            'NotReadableError'
        )
    }
    const brokenFolder = new FakeDirectoryHandle('Project', [
        new FakeFileHandle('demo.kicad_pro'),
        new FakeDirectoryHandle('sheets', [unreadableFile])
    ])

    for (const folder of [vanishedFolder, brokenFolder]) {
        const { folderInput, opened, reported } = bindFolderInput({
            showDirectoryPicker: async () => folder
        })

        await folderInput.dispatch('click')

        assert.deepEqual(opened, [])
        assert.deepEqual(reported, ['status.folderUnreadable'])
    }
})

/**
 * Verifies closing the folder picker stays silent.
 */
test('AppViewLocalFileBinder neither opens nor reports anything when the folder picker is closed', async () => {
    const { folderInput, opened, reported } = bindFolderInput({
        async showDirectoryPicker() {
            throw new DOMException('The user aborted a request.', 'AbortError')
        }
    })

    const clickEvent = await folderInput.dispatch('click')

    assert.equal(clickEvent.defaultPrevented, true)
    assert.deepEqual(opened, [])
    assert.deepEqual(reported, [])
})

/**
 * Verifies browsers that pass a whole folder through the input open and report
 * the same way as browsers with directory handles.
 */
test('AppViewLocalFileBinder opens only supported files of a folder passed through the input', async () => {
    const { folderInput, opened, reported } = bindFolderInput({})
    const notes = new FakeFile('notes.txt', 'Project/notes.txt')
    const board = new FakeFile('demo.kicad_pcb', 'Project/demo.kicad_pcb')

    folderInput.files = [notes, board]
    await folderInput.dispatch('change')
    folderInput.files = [notes]
    await folderInput.dispatch('change')
    folderInput.files = []
    await folderInput.dispatch('change')

    assert.deepEqual(opened, [[board]])
    assert.deepEqual(reported, [
        'status.folderNoSupportedFiles',
        'status.folderNoSupportedFiles'
    ])
    assert.equal(folderInput.value, '')
})
