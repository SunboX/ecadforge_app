import assert from 'node:assert/strict'
import test from 'node:test'
import { LocalFileSelectionCollector } from '../../src/ui/LocalFileSelectionCollector.mjs'

/**
 * Minimal browser File fake for local intake tests.
 */
class FakeFile {
    /** @type {string} */
    name

    /** @type {string} */
    webkitRelativePath

    /** @type {ArrayBuffer} */
    #buffer

    /**
     * @param {string} name File name.
     * @param {string} [relativePath] Browser relative path.
     */
    constructor(name, relativePath = '') {
        this.name = name
        this.webkitRelativePath = relativePath
        this.#buffer = new TextEncoder().encode(name).buffer
    }

    /**
     * @returns {Promise<ArrayBuffer>}
     */
    async arrayBuffer() {
        return this.#buffer.slice(0)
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
 * FileSystemFileHandle fake for a file that is listed but cannot be read,
 * like a file that is locked or was removed after the folder was listed.
 */
class UnreadableFileHandle extends FakeFileHandle {
    /** @type {number} */
    readAttempts = 0

    /**
     * @returns {Promise<never>}
     */
    async getFile() {
        this.readAttempts += 1
        throw new DOMException(
            'The requested file could not be read.',
            'NotReadableError'
        )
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
 * Verifies KiCad file selections can collect companion assets from one
 * browser-selected project directory.
 */
test('LocalFileSelectionCollector appends companion directory files for KiCad selections', async () => {
    const selectedFiles = [
        new FakeFile('demo.kicad_pro'),
        new FakeFile('demo.kicad_sch'),
        new FakeFile('demo.kicad_pcb')
    ]
    const projectDirectory = new FakeDirectoryHandle('Project', [
        new FakeDirectoryHandle('symbols', [
            new FakeFileHandle('logic.kicad_sym')
        ]),
        new FakeDirectoryHandle('footprints', [
            new FakeDirectoryHandle('QFN.pretty', [
                new FakeFileHandle('QFN.kicad_mod')
            ])
        ]),
        new FakeDirectoryHandle('models', [
            new FakeFileHandle('body.step'),
            new FakeFileHandle('body.3mf')
        ]),
        new FakeFileHandle('notes.txt')
    ])
    const pickerOptions = []

    const collectedFiles =
        await LocalFileSelectionCollector.collectFileInputSelection(
            selectedFiles,
            {
                windowRef: {
                    async showDirectoryPicker(options) {
                        pickerOptions.push(options)
                        return projectDirectory
                    }
                }
            }
        )

    assert.deepEqual(pickerOptions, [
        { id: 'kicad-companion-assets', mode: 'read' }
    ])
    assert.deepEqual(
        collectedFiles.map((file) => file.webkitRelativePath || file.name),
        [
            'demo.kicad_pro',
            'demo.kicad_sch',
            'demo.kicad_pcb',
            'symbols/logic.kicad_sym',
            'footprints/QFN.pretty/QFN.kicad_mod',
            'models/body.step',
            'models/body.3mf'
        ]
    )
    assert.equal(
        await collectedFiles
            .find((file) => file.name === 'body.step')
            .arrayBuffer()
            .then((buffer) => buffer.byteLength),
        'body.step'.length
    )
})

test('a single schematic can find its project and nested worksheet in the companion directory', async () => {
    const folder = new FakeDirectoryHandle('p', [
        new FakeFileHandle('a.kicad_pro'),
        new FakeDirectoryHandle('layouts', [
            new FakeFileHandle('ab.kicad_wks')
        ]),
        new FakeFileHandle('other.kicad_sch')
    ])
    const windowRef = { showDirectoryPicker: async () => folder }
    const files = await LocalFileSelectionCollector.collectFileInputSelection(
        [new FakeFile('a.kicad_sch')],
        { windowRef }
    )
    assert.deepEqual(
        files.map((file) => file.webkitRelativePath || file.name),
        ['a.kicad_sch', 'a.kicad_pro', 'layouts/ab.kicad_wks']
    )
    const all = await LocalFileSelectionCollector.collectFolderInputSelection({
        windowRef
    })
    assert.deepEqual(
        all.map((file) => file.webkitRelativePath),
        ['a.kicad_pro', 'layouts/ab.kicad_wks', 'other.kicad_sch']
    )
})

/**
 * Verifies non-KiCad selections keep their normal file-picker behavior. An
 * archive brings the files of its project along, whatever its format.
 */
test('LocalFileSelectionCollector does not request companion folders for non-KiCad selections', async () => {
    for (const name of ['board.PcbDoc', 'project.zip']) {
        const selectedFiles = [new FakeFile(name)]
        let pickerCalled = false

        const collectedFiles =
            await LocalFileSelectionCollector.collectFileInputSelection(
                selectedFiles,
                {
                    windowRef: {
                        async showDirectoryPicker() {
                            pickerCalled = true
                            return new FakeDirectoryHandle('unused')
                        }
                    }
                }
            )

        assert.equal(pickerCalled, false, name)
        assert.deepEqual(collectedFiles, selectedFiles, name)
    }
})

/**
 * Verifies cancelling the optional companion-folder prompt does not block the
 * selected KiCad project files from opening.
 */
test('LocalFileSelectionCollector keeps KiCad files when companion folder picking is cancelled', async () => {
    const selectedFiles = [new FakeFile('demo.kicad_pcb')]
    const abortError = new Error('User cancelled')
    abortError.name = 'AbortError'

    const collectedFiles =
        await LocalFileSelectionCollector.collectFileInputSelection(
            selectedFiles,
            {
                windowRef: {
                    async showDirectoryPicker() {
                        throw abortError
                    }
                }
            }
        )

    assert.deepEqual(collectedFiles, selectedFiles)
})

/**
 * Verifies direct folder picking collects supported ECAD project documents and
 * companion assets from the selected directory tree.
 */
test('LocalFileSelectionCollector collects supported files from a directory picker', async () => {
    const projectDirectory = new FakeDirectoryHandle('Project', [
        new FakeFileHandle('demo.kicad_pro'),
        new FakeFileHandle('demo.kicad_pcb'),
        new FakeDirectoryHandle('symbols', [
            new FakeFileHandle('logic.kicad_sym')
        ]),
        new FakeDirectoryHandle('models', [
            new FakeFileHandle('body.wrl'),
            new FakeFileHandle('body.3mf')
        ]),
        new FakeFileHandle('notes.txt')
    ])

    const collectedFiles =
        await LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: {
                async showDirectoryPicker(options) {
                    assert.deepEqual(options, {
                        id: 'local-project-folder',
                        mode: 'read'
                    })
                    return projectDirectory
                }
            }
        })

    assert.deepEqual(
        collectedFiles.map((file) => file.webkitRelativePath || file.name),
        [
            'demo.kicad_pro',
            'demo.kicad_pcb',
            'symbols/logic.kicad_sym',
            'models/body.wrl',
            'models/body.3mf'
        ]
    )
})

/**
 * Verifies a closed folder picker is told apart from a chosen folder, because
 * only a chosen folder is reported when nothing opens.
 */
test('LocalFileSelectionCollector returns no selection when no folder is chosen', async () => {
    const closedPicker = {
        async showDirectoryPicker() {
            throw new DOMException('The user aborted a request.', 'AbortError')
        }
    }

    assert.equal(
        await LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: closedPicker
        }),
        null
    )
    assert.equal(
        await LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: {}
        }),
        null
    )
})

/**
 * Verifies a chosen folder without supported files yields an empty list, also
 * when its subfolders hold none.
 */
test('LocalFileSelectionCollector returns an empty list for a folder without supported files', async () => {
    const folder = new FakeDirectoryHandle('Notes', [
        new FakeFileHandle('notes.txt'),
        new FakeDirectoryHandle('photos', [new FakeFileHandle('board.jpg')]),
        new FakeDirectoryHandle('empty')
    ])

    assert.deepEqual(
        await LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: { showDirectoryPicker: async () => folder }
        }),
        []
    )
})

/**
 * Verifies only the files that can be opened are read, so that another file
 * that cannot be read does not keep the folder from opening.
 */
test('LocalFileSelectionCollector reads only the supported files of a folder', async () => {
    const lockFile = new UnreadableFileHandle('demo.kicad_pcb.lck')
    const cacheFile = new UnreadableFileHandle('index.db')
    const folder = new FakeDirectoryHandle('Project', [
        lockFile,
        new FakeFileHandle('demo.kicad_pcb'),
        new FakeDirectoryHandle('cache', [cacheFile])
    ])

    const collectedFiles =
        await LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: { showDirectoryPicker: async () => folder }
        })

    assert.deepEqual(
        collectedFiles.map((file) => file.webkitRelativePath),
        ['demo.kicad_pcb']
    )
    assert.equal(lockFile.readAttempts, 0)
    assert.equal(cacheFile.readAttempts, 0)
})

/**
 * Verifies a supported file that cannot be read fails the folder with the
 * browser error instead of opening an incomplete project.
 */
test('LocalFileSelectionCollector rejects when a supported file of the folder cannot be read', async () => {
    const folder = new FakeDirectoryHandle('Project', [
        new FakeFileHandle('demo.kicad_pro'),
        new UnreadableFileHandle('demo.kicad_sch')
    ])

    await assert.rejects(
        LocalFileSelectionCollector.collectFolderInputSelection({
            windowRef: { showDirectoryPicker: async () => folder }
        }),
        { name: 'NotReadableError' }
    )
})

/**
 * Verifies the files a browser passes for a whole folder are narrowed to the
 * ones ECAD Forge can open, the same as for a directory picker.
 */
test('LocalFileSelectionCollector keeps the supported files of a whole folder', () => {
    const files = [
        new FakeFile('notes.txt', 'Project/notes.txt'),
        new FakeFile('demo.kicad_pcb', 'Project/demo.kicad_pcb'),
        new FakeFile('body.step', 'Project/models/body.step'),
        new FakeFile('demo.kicad_pcb.lck', 'Project/demo.kicad_pcb.lck')
    ]

    assert.deepEqual(
        LocalFileSelectionCollector.selectSupportedFolderFiles(files),
        [files[1], files[2]]
    )
    assert.deepEqual(
        LocalFileSelectionCollector.selectSupportedFolderFiles(null),
        []
    )
})
