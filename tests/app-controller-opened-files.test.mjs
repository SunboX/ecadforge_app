import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../src/core/ecad/EcadParserService.mjs'
import { FakeDesign } from './helpers/FakeDesign.mjs'
import { FakePartDocuments } from './helpers/FakePartDocuments.mjs'
import { FakeProjectArchives } from './helpers/FakeProjectArchives.mjs'
import { FakeProjectSession } from './helpers/FakeProjectSession.mjs'
import { FakeStepWorker } from './helpers/FakeStepWorker.mjs'

const { ALTIUM, KICAD } = FakeProjectSession

/**
 * Builds the files of an Altium project.
 * @param {string} name Name of the board.
 * @param {number} height Height of its model in millimeters.
 * @returns {{ [path: string]: string | Uint8Array }} Contents by path.
 */
function altiumProject(name, height) {
    return {
        [name + '.PcbDoc']: ALTIUM,
        'BLOCK.step': FakeStepWorker.model(height)
    }
}

/**
 * Builds the files of a KiCad project.
 * @param {string} name Name of the board.
 * @param {number} height Height of its model in millimeters.
 * @returns {{ [path: string]: string }} Contents by path.
 */
function kicadProject(name, height) {
    return {
        [name + '.kicad_pcb']: KICAD,
        '3d/BLOCK.step': FakeStepWorker.model(height)
    }
}

/**
 * Moves the files of a project into a folder.
 * @param {string} folder Folder.
 * @param {{ [path: string]: string | Uint8Array }} files Contents by path.
 * @returns {{ [path: string]: string | Uint8Array }}
 */
function inFolder(folder, files) {
    return Object.fromEntries(
        Object.entries(files).map(([path, content]) => [
            folder + '/' + path,
            content
        ])
    )
}

/**
 * Writes a KiCad sheet that shows the part of the boards.
 * @param {string} name Name of its symbol.
 * @returns {string}
 */
function sheet(name) {
    return FakePartDocuments.sheet(
        [{ symbol: name }],
        [FakePartDocuments.symbol({ name })]
    )
}

/** Projects of one kind use the same names for different models. */
const PROJECTS = {
    'loose Altium files': altiumProject,
    'loose KiCad files': kicadProject,
    'Altium archives': (name, height) => ({
        [name + '.zip']: FakeProjectArchives.zip(altiumProject(name, height))
    }),
    'KiCad archives of one name': (name, height) => ({
        'project.zip': FakeProjectArchives.zip(kicadProject(name, height))
    })
}

for (const [kind, project] of Object.entries(PROJECTS)) {
    test(`boards from ${kind} keep their own models`, async () => {
        const session = await FakeProjectSession.start()
        await session.open(project('first', 1))
        await session.open(project('second', 3))
        const name = (part) =>
            part + (kind.includes('KiCad') ? '.kicad_pcb' : '.PcbDoc')

        assert.deepEqual(await session.modelsOnBoard(name('first')), [1])
        assert.deepEqual(await session.modelsOnBoard(name('second')), [3])
        assert.deepEqual(await session.modelsOnBoard(name('first')), [1])
        assert.deepEqual(FakeStepWorker.read, [1, 3])

        session.use('bindHomeNavigation')
        await session.open(project('third', 5))
        assert.deepEqual(await session.modelsOnBoard(name('third')), [5])
    })
}

test('projects opened in one step keep the models of their folders', async () => {
    const steps = {
        PcbDoc: [
            {
                ...inFolder('all/one', altiumProject('first', 1)),
                ...inFolder('all/two', altiumProject('second', 3))
            },
            {
                ...PROJECTS['Altium archives']('first', 1),
                ...PROJECTS['Altium archives']('second', 3)
            }
        ],
        kicad_pcb: [
            {
                ...inFolder('all/one', kicadProject('first', 1)),
                ...inFolder('all/two', kicadProject('second', 3))
            }
        ]
    }

    for (const [type, files] of Object.entries(steps)) {
        for (const step of files) {
            const session = await FakeProjectSession.start()
            await session.open(step)
            assert.deepEqual(await session.modelsOnBoard('first.' + type), [1])
            assert.deepEqual(await session.modelsOnBoard('second.' + type), [3])
        }
    }
})

test('a single part gets the model and the symbol of its own project', async () => {
    const session = await FakeProjectSession.start()
    await session.open({
        ...kicadProject('first', 1),
        'first.kicad_sch': sheet('FIRST')
    })
    await session.open({
        ...kicadProject('second', 3),
        'second.kicad_sch': sheet('SECOND')
    })
    await session.open({ 'third.kicad_pcb': KICAD })

    for (const name of ['first.kicad_pcb', 'first.kicad_sch']) {
        assert.deepEqual(await session.part(name), {
            models: [1],
            symbol: 'FIRST'
        })
    }
    for (const name of ['second.kicad_pcb', 'second.kicad_sch']) {
        assert.deepEqual(await session.part(name), {
            models: [3],
            symbol: 'SECOND'
        })
    }
    // Without a sheet the symbol is a box with the name of the footprint.
    assert.deepEqual(await session.part('third.kicad_pcb'), {
        models: [],
        symbol: 'LAND'
    })
})

test('a part selected on a sheet is that of the nearest board', async () => {
    const session = await FakeProjectSession.start()
    await session.open({
        ...inFolder('one', kicadProject('board', 1)),
        ...inFolder('two', kicadProject('board', 3)),
        'one/sheet.kicad_sch': sheet('FIRST'),
        'two/sheet.kicad_sch': sheet('SECOND')
    })

    assert.deepEqual(await session.part('one/sheet.kicad_sch'), {
        models: [1],
        symbol: 'FIRST'
    })
    assert.deepEqual(await session.part('two/sheet.kicad_sch'), {
        models: [3],
        symbol: 'SECOND'
    })
})

test('files opened without a board serve every board', async () => {
    for (const [type, project] of [
        ['PcbDoc', altiumProject],
        ['kicad_pcb', kicadProject]
    ]) {
        const session = await FakeProjectSession.start()
        const bare = (name) => ({
            [name]: type === 'PcbDoc' ? ALTIUM : KICAD
        })
        const { ['any.' + type]: _board, ...models } = project('any', 1)

        await session.open(bare('first.' + type))
        await session.open(models)
        await session.open(bare('second.' + type))
        await session.open(project('third', 3))

        assert.deepEqual(await session.modelsOnBoard('first.' + type), [1])
        assert.deepEqual(await session.modelsOnBoard('second.' + type), [1])
        // Its own file has the same name and comes first.
        assert.deepEqual(await session.modelsOnBoard('third.' + type), [3])
    }
})

test('a model file that two projects share serves both', async () => {
    const session = await FakeProjectSession.start()
    const project = PROJECTS['KiCad archives of one name']
    await session.open(project('first', 1))
    await session.open(project('second', 1))

    assert.equal(session.snapshot.sessionAssets.length, 1)
    assert.deepEqual(await session.modelsOnBoard('first.kicad_pcb'), [1])
    assert.deepEqual(await session.modelsOnBoard('second.kicad_pcb'), [1])
    assert.deepEqual(FakeStepWorker.read, [1])
})

test('a sheet opened on its own belongs to the open board', async () => {
    const session = await FakeProjectSession.start()
    await session.open(kicadProject('board', 1))
    await session.open({ 'later/other.kicad_sch': sheet('LATER') })

    for (const name of ['board.kicad_pcb', 'other.kicad_sch']) {
        assert.deepEqual(await session.part(name), {
            models: [1],
            symbol: 'LATER'
        })
    }
})

test('a sheet of another design lends no symbol to a board', async () => {
    const session = await FakeProjectSession.start()
    const pins = FakeDesign.numbers(16)
    await session.open({
        'other.kicad_sch': FakeDesign.sheet([
            { reference: 'U1', symbol: 'FOREIGN', pins },
            { reference: 'U2', symbol: 'FOREIGN', pins }
        ])
    })
    const pads = FakeDesign.numbers(5, 'P')
    await session.open({
        'board.kicad_pcb': FakeDesign.board([
            { reference: 'U1', footprint: 'BOX', pads }
        ])
    })

    // Neither of them finds a counterpart, as if it were open alone.
    assert.deepEqual(await session.part('board.kicad_pcb'), {
        models: [],
        symbol: 'BOX'
    })
    assert.match(
        session.status,
        /No open schematic of this design shows U1, so its symbol is only a box/u
    )
    assert.deepEqual(await session.part('other.kicad_sch'), {
        models: [],
        symbol: 'FOREIGN'
    })
    assert.match(session.status, /1 warning/u)
})

test('a board without model files gets none from another project', async () => {
    const session = await FakeProjectSession.start()
    await session.open(altiumProject('first', 1))
    await session.open({ 'second.PcbDoc': ALTIUM })

    assert.deepEqual(await session.modelsOnBoard('second.PcbDoc'), [])
    assert.match(session.status, /1 warning/u)
    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [1])
})

test('a project that is still loading does not change an export', async () => {
    let finish
    const waiting = new Promise((resolve) => {
        finish = resolve
    })
    const session = await FakeProjectSession.start({
        parser: {
            parseEntries: async (entries, options) => {
                if (entries[0].name === 'second.PcbDoc') await waiting
                return EcadParserService.parseEntries(entries, {
                    ...options,
                    worker: false
                })
            }
        }
    })
    await session.open({ 'first.PcbDoc': ALTIUM })
    const opened = session.open(altiumProject('second', 3))

    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [])
    finish()
    await opened
    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [])
    assert.deepEqual(await session.modelsOnBoard('second.PcbDoc'), [3])
})

test('model files stay when the board opened with them is damaged', async () => {
    const session = await FakeProjectSession.start()
    await session.open({ 'first.PcbDoc': ALTIUM })
    await session.open({ ...altiumProject('second', 3), 'second.PcbDoc': '' })

    assert.equal(session.snapshot.parseStatus, 'error')
    assert.equal(session.snapshot.documents.length, 1)
    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [3])
})

test('the rest of a Git project belongs to its first part', async (t) => {
    const parts = { first: kicadProject('first', 1), rest: {} }
    globalThis.requestIdleCallback = (callback) => {
        parts.arrived = callback()
    }
    t.after(() => delete globalThis.requestIdleCallback)
    const entry = ([name, content]) => ({
        name,
        buffer: new TextEncoder().encode(content).buffer
    })
    const session = await FakeProjectSession.start({
        githubSourceLoader: {
            loadUrl: async () => ({
                formatFamily: 'kicad',
                entries: [entry(['git.kicad_sch', sheet('GIT')])],
                deferredSource: Promise.resolve({
                    includeDeferredAssets: true,
                    entries: [entry(['git.kicad_pcb', KICAD])],
                    assets: [
                        {
                            name: 'BLOCK.step',
                            relativePath: '3d/BLOCK.step',
                            data: new TextEncoder().encode(
                                FakeStepWorker.model(3)
                            ),
                            format: 'step'
                        }
                    ]
                })
            })
        }
    })
    await session.open(kicadProject('first', 1))
    await session.use('bindGitHubOpen', 'https://git.invalid/made')
    await parts.arrived

    assert.deepEqual(await session.modelsOnBoard('first.kicad_pcb'), [1])
    assert.deepEqual(await session.modelsOnBoard('git.kicad_pcb'), [3])
    assert.equal((await session.part('git.kicad_pcb')).symbol, 'GIT')
    assert.equal((await session.part('first.kicad_pcb')).symbol, 'LAND')
})

test('a search for models does not count the files of other projects', async () => {
    const asked = []
    const session = await FakeProjectSession.start({
        modelSearchService: {
            resolveSessionAssets: async (
                _documentModel,
                { enabled, sessionAssets }
            ) => {
                asked.push([
                    enabled,
                    ...sessionAssets.map(({ relativePath }) => relativePath)
                ])
                return sessionAssets
            }
        }
    })
    await session.open(inFolder('one', altiumProject('first', 1)))
    await session.open(inFolder('two', altiumProject('second', 3)))

    session.use('bindModelSearchPreferenceChange', true)
    await session.modelsOnBoard('first.PcbDoc')
    await session.part('first.PcbDoc')
    session.use('bindModelSearchPreferenceChange', false)
    await new Promise((resolve) => setImmediate(resolve))

    assert.deepEqual(asked, [
        [true, 'two/BLOCK.step'],
        [true, 'one/BLOCK.step'],
        [true, 'one/BLOCK.step'],
        [false, 'one/BLOCK.step', 'two/BLOCK.step']
    ])
    assert.equal(session.snapshot.sessionAssets.length, 2)
})

test('the start page forgets the models once their exports have ended', async () => {
    const session = await FakeProjectSession.start()
    await session.open(altiumProject('first', 1))
    FakeStepWorker.onRead = () => session.use('bindHomeNavigation')

    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [1])
    assert.equal(session.snapshot.documents.length, 0)
    assert.equal(FakeStepWorker.running, 0)

    FakeStepWorker.onRead = null
    await session.open(altiumProject('first', 1))
    assert.deepEqual(await session.modelsOnBoard('first.PcbDoc'), [1])
    assert.equal(FakeStepWorker.running, 1)
})
