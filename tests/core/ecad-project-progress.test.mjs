import assert from 'node:assert/strict'
import test from 'node:test'

import { EcadProjectProgress } from '../../src/core/ecad/EcadProjectProgress.mjs'

/** A load with a clock of its own. */
class FakeLoad {
    /** Time in milliseconds. */
    now = 5000

    /** @type {import('../../src/core/ecad/EcadProjectProgress.mjs').LoadRow[]} */
    rows = []

    /**
     * Announces the files.
     * @param {Record<string, { [name: string]: number }>} files Sizes in bytes by name and format.
     */
    constructor(files) {
        const projects = Object.fromEntries(
            Object.entries(files).map(([format, sizes]) => [
                format,
                Object.entries(sizes).map(([name, bytes]) => ({
                    name,
                    buffer: new ArrayBuffer(bytes)
                }))
            ])
        )
        this.progress = new EcadProjectProgress(
            projects,
            (row) => this.rows.push(row),
            () => this.now
        )
    }

    /** @returns {import('../../src/core/ecad/EcadProjectProgress.mjs').LoadRow} Last row. */
    get last() {
        return this.rows.at(-1)
    }

    /**
     * Lets a toolkit work and tell how far it is.
     * @param {string} format Source format.
     * @param {{ took?: number, name?: string, place?: number[], phase?: string, count?: number[], work: number[] }} step Milliseconds that have passed, the document with its place among all, its phase, what this phase counts, and the work that is done, that ends the phase, and of the whole project.
     * @returns {void}
     */
    tell(
        format,
        { took = 0, name = 'board', place = [0, 1], phase, count = [], work }
    ) {
        this.now += took
        this.progress.update(format, {
            stage: 'project',
            completed: place[0],
            total: place[1],
            detail: name,
            ...(phase && {
                document: { phase, completed: count[0], total: count[1] }
            }),
            work: { completed: work[0], stepEnd: work[1], total: work[2] }
        })
    }
}

/**
 * Creates the document of a finished load.
 * @param {string} format Source format.
 * @param {number} [elements] Number of its elements.
 * @returns {object}
 */
function finished(format, elements = 0) {
    return { source: { format }, model: Array(elements).fill({}) }
}

test('a load goes with the work of the toolkit and ends with the view', () => {
    const load = new FakeLoad({ gerber: { 'package.zip': 1e6 } })
    load.tell('gerber', { phase: 'decode', work: [0, 60, 100] })
    load.tell('gerber', { took: 30, phase: 'decode', work: [30, 60, 100] })
    load.tell('gerber', { took: 40, phase: 'validate', work: [70, 100, 100] })
    load.progress.finish('gerber')
    load.progress.complete([finished('gerber')])

    const fractions = load.rows.map(({ fraction }) => fraction)
    assert.equal(fractions[0], 0)
    assert.ok(Math.abs(fractions[1] / fractions[2] - 30 / 70) < 1e-9)
    // The page still has to show what the toolkit has read.
    assert.ok(Math.abs(fractions[3] / fractions[2] - 100 / 70) < 1e-9)
    assert.ok(fractions[3] < 0.9)

    const [first, , , view] = load.rows
    assert.ok(Math.abs(first.stepEnd / fractions[2] - 60 / 70) < 1e-9)
    assert.equal(view.key, 'progress.preparingView')
    assert.equal(view.stepEnd, 1)
})

test('the time that is left goes with the speed of the computer', () => {
    const rest = (took) => {
        const load = new FakeLoad({ kicad: { 'board.kicad_pcb': 1e6 } })
        load.tell('kicad', { phase: 'decode', work: [0, 400, 1000] })
        load.tell('kicad', { took, phase: 'decode', work: [500, 600, 1000] })

        return load.last.rest
    }

    assert.ok(rest(1000) > 1.6 * rest(500))
    assert.ok(rest(1000) < 2 * rest(500))
    // As long as nothing is done, the usual time counts.
    const load = new FakeLoad({ kicad: { 'board.kicad_pcb': 1e6 } })
    load.tell('kicad', { phase: 'decode', work: [0, 400, 1000] })
    assert.ok(load.last.rest > 1000 && load.last.rest < 2000)
})

test('the first drawing is a step that tells how long the view takes', () => {
    const outlines = [
        { fileName: 'board.PcbDoc', sourceFormat: 'altium', kind: 'pcb' }
    ]
    const drawFor = (took) => {
        const load = new FakeLoad({ altium: { 'board.PcbDoc': 1e6 } })
        const drawn = []
        const viewer = load.progress.follow({
            select: () => 'board.PcbDoc',
            onNativeModel: (native, fileName) => {
                load.now += took
                drawn.push([native, fileName])
            }
        })
        assert.equal(viewer.select(outlines), 'board.PcbDoc')
        load.tell('altium', { phase: 'decode', work: [0, 500, 1000] })
        load.tell('altium', {
            took: 500,
            phase: 'adapt',
            work: [500, 1e3, 1e3]
        })
        viewer.onNativeModel('native', 'board.PcbDoc')
        assert.deepEqual(drawn, [['native', 'board.PcbDoc']])
        const drawing = load.last
        load.tell('altium', { phase: 'adapt', work: [500, 1000, 1000] })

        return [drawing, load.last]
    }

    const [drawing, afterwards] = drawFor(300)
    assert.equal(drawing.key, 'progress.drawing')
    assert.equal(drawing.detail, 'board.PcbDoc')
    assert.ok(drawing.stepEnd > drawing.fraction)
    assert.ok(afterwards.fraction > drawing.fraction)

    // A drawing that takes longer belongs to a view that takes longer.
    const [, slow] = drawFor(900)
    assert.ok(slow.rest > afterwards.rest + 600)
})

test('a drawing out of an archive counts like all documents in there', () => {
    const load = new FakeLoad({ kicad: { 'project.zip': 1e6 } })
    const outlines = ['first', 'second'].map((name) => ({
        fileName: `project/${name}.kicad_sch`,
        sourceFormat: 'kicad',
        kind: 'schematic'
    }))
    const viewer = load.progress.follow({
        select: (rows) => rows[1].fileName,
        onNativeModel: () => {}
    })
    viewer.select(outlines)
    load.tell('kicad', { phase: 'decode', work: [0, 100, 1000] })
    viewer.onNativeModel({}, outlines[1].fileName)

    assert.equal(load.last.key, 'progress.drawing')
    assert.equal(load.last.detail, 'second.kicad_sch')
    assert.ok(load.last.stepEnd > load.last.fraction)
})

test('nothing is drawn first without a viewer that wants it', () => {
    const load = new FakeLoad({ kicad: { 'board.kicad_pcb': 1000 } })
    assert.equal(load.progress.follow(undefined), undefined)

    const viewer = load.progress.follow({
        select: () => '',
        onNativeModel: () => {}
    })
    assert.equal(viewer.select([]), '')
})

test('many elements take the page longer when there is no drawing', () => {
    const rest = (elements) => {
        const load = new FakeLoad({ circuitjson: { 'board.json': 1e6 } })
        load.tell('circuitjson', { phase: 'validate', work: [50, 60, 60] })
        load.progress.finish('circuitjson')
        load.progress.complete([finished('circuitjson', elements)])

        return load.last.rest
    }

    assert.ok(rest(20000) > 5 * rest(2000))
})

test('files of several formats count together', () => {
    const load = new FakeLoad({
        altium: { 'first.PcbDoc': 1e6 },
        circuitjson: {},
        kicad: { 'second.kicad_pcb': 1e6 }
    })
    assert.equal(load.last.key, 'progress.formats')
    assert.deepEqual([load.last.completed, load.last.total], [0, 2])

    load.tell('altium', { phase: 'decode', work: [50, 60, 100] })
    const half = load.last.fraction
    load.tell('kicad', { phase: 'decode', work: [50, 60, 100] })
    assert.ok(load.last.fraction > half)
    // How many documents of one format are read says nothing here.
    const { length } = load.rows
    load.tell('kicad', { took: 1000, place: [1, 1], work: [100, 100, 100] })
    assert.equal(load.rows.length, length)

    load.progress.finish('kicad')
    assert.equal(load.last.key, 'progress.formats')
    assert.deepEqual([load.last.completed, load.last.total], [1, 2])
    load.progress.finish('altium')
    load.progress.complete([finished('altium'), finished('kicad')])
    assert.equal(load.last.key, 'progress.preparingView')

    const fractions = load.rows.map(({ fraction }) => fraction)
    assert.ok(fractions.every((x, i) => !i || x >= fractions[i - 1]))
})

test('a row names the file, and its place among several ones', () => {
    const load = new FakeLoad({ kicad: { 'project.zip': 1000 } })
    const detail = (name, place) => {
        load.tell('kicad', { name, place, phase: 'decode', work: [1, 2, 9] })

        return load.last.detail
    }

    assert.equal(
        detail('project/main.kicad_sch', [0, 3]),
        'main.kicad_sch · 1 / 3'
    )
    assert.equal(
        detail('folder\\main.kicad_sch', [2, 3]),
        'main.kicad_sch · 3 / 3'
    )
    assert.equal(detail('board.kicad_pcb', [0, 1]), 'board.kicad_pcb')
    assert.equal(detail('main.kicad_sch', [3, 3]), 'main.kicad_sch')
    assert.equal(detail('', [0, 1]), '')
})

test('a phase passes on what it counts', () => {
    const load = new FakeLoad({ altium: { 'sheet.SchDoc': 1000 } })
    load.tell('altium', {
        phase: 'records',
        count: [500, 2000],
        work: [1, 2, 9]
    })

    assert.equal(load.last.key, 'progress.records')
    assert.deepEqual([load.last.completed, load.last.total], [500, 2000])
})

test('rows that only count documents come at most every 50 ms', () => {
    const load = new FakeLoad({ kicad: { 'project.zip': 1000 } })
    for (let index = 0; index <= 100; index++) {
        load.tell('kicad', {
            took: 10,
            place: [index, 100],
            work: [index, index, 100]
        })
    }

    assert.equal(load.rows.length, 21)
    assert.ok(load.rows.every(({ key }) => key === 'progress.parsing'))
    assert.deepEqual([load.last.completed, load.last.total], [100, 100])
})

test('rows that only count documents say nothing beside the steps', () => {
    const load = new FakeLoad({ gerber: { 'package.zip': 1000 } })
    load.tell('gerber', { place: [0, 2], work: [0, 0, 100] })
    assert.equal(load.last.key, 'progress.parsing')

    const step = { took: 100, phase: 'decode' }
    load.tell('gerber', { ...step, place: [0, 2], work: [0, 50, 100] })
    load.tell('gerber', { took: 100, place: [1, 2], work: [50, 50, 100] })
    load.tell('gerber', { ...step, place: [1, 2], work: [50, 100, 100] })
    load.tell('gerber', { took: 100, place: [2, 2], work: [100, 100, 100] })

    assert.deepEqual(
        load.rows.slice(1).map(({ key, detail }) => [key, detail]),
        [
            ['progress.decode', 'board · 1 / 2'],
            ['progress.decode', 'board · 2 / 2']
        ]
    )
})

test('steps inside a toolkit do not count twice', () => {
    const load = new FakeLoad({ kicad: { 'board.kicad_pcb': 1000 } })
    load.progress.update('kicad', { stage: 'decode' })

    assert.deepEqual(load.rows, [])
})

test('files that no toolkit reads have no progress', () => {
    const load = new FakeLoad({ altium: {}, gerber: {} })
    load.progress.complete([])

    assert.deepEqual(load.rows, [])
})
