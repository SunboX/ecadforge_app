import assert from 'node:assert/strict'
import test from 'node:test'
import { AppViewLocalFileBinder } from '../../src/ui/AppViewLocalFileBinder.mjs'

/**
 * Event target that stands for the page and tells whether a drag event was
 * taken from the browser.
 */
class FakePage {
    /** @type {Map<string, ((event: any) => void)[]>} */
    #listeners = new Map()

    /**
     * Registers one listener.
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, [
            ...(this.#listeners.get(type) || []),
            listener
        ])
    }

    /**
     * Fires one drag event.
     * @param {string} type Event type.
     * @param {Record<string, any>} event Event payload.
     * @returns {boolean} Whether the page took the event.
     */
    fire(type, event) {
        let taken = false
        const payload = {
            type,
            relatedTarget: null,
            preventDefault: () => (taken = true),
            ...event
        }
        for (const listener of this.#listeners.get(type) || []) {
            listener(payload)
        }
        return taken
    }
}

/**
 * Creates a panel that records its classes.
 * @returns {{ classList: Set<string> & { remove: (name: string) => void } }}
 */
function createPanel() {
    const classList = new Set()
    classList.remove = (name) => classList.delete(name)
    return { classList }
}

/**
 * Creates the entry of one dropped file.
 * @param {string} fullPath Path from the dropped folder on.
 * @returns {object}
 */
function fileEntry(fullPath) {
    const name = fullPath.split('/').pop()
    return {
        isDirectory: false,
        name,
        fullPath,
        file: (resolve) => resolve({ name, size: 1 })
    }
}

/**
 * Creates the entry of one dropped folder, whose content comes in portions.
 * @param {string} fullPath Path of the folder.
 * @param {object[][]} portions Entries of the folder as the browser hands them out.
 * @returns {object}
 */
function folderEntry(fullPath, portions) {
    return {
        isDirectory: true,
        name: fullPath.split('/').pop(),
        fullPath,
        createReader() {
            const rest = [...portions]
            return {
                readEntries: (resolve) => resolve(rest.shift() || [])
            }
        }
    }
}

/**
 * Creates the data of a drop.
 * @param {object[]} entries Dropped entries.
 * @returns {object}
 */
function dropOf(entries) {
    return {
        types: ['Files'],
        files: entries.map((entry) => ({ name: entry.name })),
        items: entries.map((entry) => ({
            kind: 'file',
            webkitGetAsEntry: () => entry
        }))
    }
}

/**
 * Binds a page and records what its drops open and report.
 * @returns {{ page: FakePage, panel: ReturnType<typeof createPanel>, opened: string[][], reported: string[], scans: string[] }}
 */
function bindPage() {
    const result = {
        page: new FakePage(),
        panel: createPanel(),
        opened: [],
        reported: [],
        scans: []
    }
    AppViewLocalFileBinder.bindDrop({
        documentRef: result.page,
        panels: [result.panel, null],
        activity: {
            start(key) {
                result.scans.push(key)
                return { finish: () => result.scans.push('finished') }
            }
        },
        callback: (files) =>
            result.opened.push(
                files.map((file) => file.webkitRelativePath || file.name)
            ),
        onFolderProblem: (key) => result.reported.push(key)
    })
    return result
}

/**
 * Lets the asynchronous reading of a drop finish.
 * @returns {Promise<void>}
 */
function settle() {
    return new Promise((resolve) => setTimeout(resolve, 5))
}

test('files dropped anywhere on the page open and do not leave it', async () => {
    const { page, panel, opened, scans } = bindPage()
    const dataTransfer = dropOf([
        fileEntry('/made.kicad_pcb'),
        fileEntry('/notes.txt')
    ])

    assert.equal(page.fire('dragenter', { dataTransfer }), true)
    assert.equal(page.fire('dragover', { dataTransfer }), true)
    assert.equal(dataTransfer.dropEffect, 'copy')
    assert.ok(panel.classList.has('is-dragover'))
    assert.equal(page.fire('drop', { dataTransfer }), true)
    assert.equal(panel.classList.has('is-dragover'), false)
    await settle()

    // The app names files it cannot open, so they are not left out here.
    assert.deepEqual(opened, [['made.kicad_pcb', 'notes.txt']])
    assert.deepEqual(scans, [])
})

test('dragged text and links keep the behavior of the browser', async () => {
    const { page, panel, opened } = bindPage()
    const dataTransfer = { types: ['text/plain', 'text/uri-list'], files: [] }

    for (const type of ['dragenter', 'dragover', 'drop']) {
        assert.equal(page.fire(type, { dataTransfer }), false, type)
    }
    await settle()

    assert.equal(panel.classList.has('is-dragover'), false)
    assert.deepEqual(opened, [])
})

test('the drop mark stays until the files leave the page', () => {
    const { page, panel } = bindPage()
    page.fire('dragenter', { dataTransfer: dropOf([]) })

    page.fire('dragleave', { relatedTarget: {} })
    assert.ok(panel.classList.has('is-dragover'))
    page.fire('dragleave', { relatedTarget: null })
    assert.equal(panel.classList.has('is-dragover'), false)
})

test('a dropped folder opens its supported files with their paths', async () => {
    const { page, opened, reported, scans } = bindPage()
    const project = folderEntry('/project', [
        [fileEntry('/project/made.kicad_pcb'), fileEntry('/project/notes.txt')],
        [
            folderEntry('/project/models', [
                [fileEntry('/project/models/body.step')]
            ])
        ]
    ])

    page.fire('drop', {
        dataTransfer: dropOf([project, fileEntry('/readme.txt')])
    })
    await settle()

    assert.deepEqual(opened, [
        ['project/made.kicad_pcb', 'project/models/body.step', 'readme.txt']
    ])
    assert.deepEqual(reported, [])
    assert.deepEqual(scans, ['progress.scanning', 'finished'])
})

test('a dropped folder that opens nothing says why', async () => {
    const empty = bindPage()
    empty.page.fire('drop', {
        dataTransfer: dropOf([
            folderEntry('/texts', [[fileEntry('/texts/notes.txt')]])
        ])
    })
    const unreadable = bindPage()
    unreadable.page.fire('drop', {
        dataTransfer: dropOf([
            {
                ...folderEntry('/gone', []),
                createReader: () => ({
                    readEntries: (_resolve, reject) =>
                        reject(new Error('The folder is gone.'))
                })
            }
        ])
    })
    await settle()

    assert.deepEqual(empty.opened, [])
    assert.deepEqual(empty.reported, ['status.folderNoSupportedFiles'])
    assert.deepEqual(unreadable.opened, [])
    assert.deepEqual(unreadable.reported, ['status.folderUnreadable'])
    assert.equal(unreadable.scans.at(-1), 'finished')
})
