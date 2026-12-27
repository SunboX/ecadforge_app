import assert from 'node:assert/strict'
import test from 'node:test'
import { LocalFileSelectionCollector } from '../../src/ui/LocalFileSelectionCollector.mjs'

/** @param {...string} links Child paths. @returns {string} A schematic with the requested sheets. */
function schematic(...links) {
    return (
        '(kicad_sch ' +
        links
            .map((path) => `(sheet (property "Sheetfile" "${path}"))`)
            .join(' ') +
        ')'
    )
}

/**
 * Presents a directory with file handles that log every requested path.
 * @param {File[]} selected Files picked explicitly.
 * @param {Record<string, string | null>} contents Granted files, with null marking a failed read.
 * @returns {Promise<{ paths: string[], opened: string[] }>} Imported paths and opened handles.
 */
async function collect(selected, contents) {
    const root = new Map()
    const opened = []
    for (const [path, content] of Object.entries(contents)) {
        const parts = path.split('/')
        const name = parts.pop()
        let directory = root
        for (const part of parts) {
            if (!directory.has(part)) {
                directory.set(
                    part,
                    Object.assign(new Map(), { kind: 'directory' })
                )
            }
            directory = directory.get(part)
        }
        directory.set(name, {
            kind: 'file',
            /** @returns {Promise<File>} File from the chosen folder. */
            async getFile() {
                opened.push(path)
                if (content === null) throw new Error('Removed')
                return new File([content], name)
            }
        })
    }
    const files = await LocalFileSelectionCollector.collectFileInputSelection(
        selected,
        { windowRef: { showDirectoryPicker: async () => root } }
    )
    return {
        paths: files.map((file) => file.webkitRelativePath || file.name),
        opened
    }
}

test('a project selection follows declared roots, nested paths and shared sheets within the chosen folder', async () => {
    const project = JSON.stringify({
        schematic: {
            top_level_sheets: [
                { filename: 'a/start.kicad_sch' },
                { filename: 'b/start.kicad_sch' }
            ]
        }
    })
    const { paths, opened } = await collect(
        [new File([project], 'unit.kicad_pro')],
        {
            'a/start.kicad_sch': schematic('leaf.kicad_sch'),
            'b/start.kicad_sch': schematic('leaf.kicad_sch'),
            'a/leaf.kicad_sch': schematic('../shared.kicad_sch'),
            'b/leaf.kicad_sch': schematic('${KIPRJMOD}/shared.kicad_sch'),
            'shared.kicad_sch': schematic('a/start.kicad_sch'),
            'unit.kicad_sch': schematic(),
            'leaf.kicad_sch': schematic(),
            'b/shared.kicad_sch': schematic()
        }
    )
    const linked = [
        'a/start.kicad_sch',
        'b/start.kicad_sch',
        'a/leaf.kicad_sch',
        'b/leaf.kicad_sch',
        'shared.kicad_sch'
    ]
    assert.deepEqual(paths, ['unit.kicad_pro', ...linked])
    assert.deepEqual(opened, linked)
})

test('projects without declared roots include the matching schematic and its descendants', async () => {
    const { paths, opened } = await collect(
        [new File(['{}'], 'unit.kicad_pro')],
        {
            'unit.kicad_sch': schematic('sub/detail.kicad_sch'),
            'sub/detail.kicad_sch': schematic(),
            'unrelated.kicad_sch': schematic()
        }
    )
    assert.deepEqual(opened, ['unit.kicad_sch', 'sub/detail.kicad_sch'])
    assert.deepEqual(paths, ['unit.kicad_pro', ...opened])
})

test('a selected schematic supplies its own links and retains readable branches when a child is unavailable', async () => {
    const source = schematic(
        'absent.kicad_sch',
        'removed.kicad_sch',
        'sub/a.kicad_sch'
    )
    const { paths, opened } = await collect(
        [new File([source], 'start.kicad_sch')],
        {
            'start.kicad_sch': schematic('other.kicad_sch'),
            'other.kicad_pro': '{}',
            'other.kicad_sch': schematic(),
            'removed.kicad_sch': null,
            'sub/a.kicad_sch': schematic('../start.kicad_sch', 'b.kicad_sch'),
            'sub/b.kicad_sch': schematic()
        }
    )
    assert.deepEqual(opened, [
        'other.kicad_pro',
        'removed.kicad_sch',
        'sub/a.kicad_sch',
        'sub/b.kicad_sch'
    ])
    assert.deepEqual(paths, [
        'start.kicad_sch',
        'other.kicad_pro',
        'sub/a.kicad_sch',
        'sub/b.kicad_sch'
    ])
})
