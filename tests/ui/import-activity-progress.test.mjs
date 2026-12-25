import assert from 'node:assert/strict'
import test from 'node:test'

import { ImportActivityProgress } from '../../src/ui/ImportActivityProgress.mjs'

/**
 * Starts a load with an indicator that keeps what it gets.
 * @param {boolean} [reading] Whether the load also reads local files.
 * @returns {{ progress: ImportActivityProgress, rows: object[], events: string[] }}
 */
function startLoad(reading) {
    const rows = []
    const events = []
    const activity = {
        start(key) {
            events.push('start ' + key)
            return {
                update: (key, completed, total, detail, fraction, pace) =>
                    rows.push({
                        key,
                        completed,
                        total,
                        detail,
                        fraction,
                        pace
                    }),
                finish: () => events.push('finish')
            }
        }
    }

    return {
        progress: new ImportActivityProgress(activity, reading),
        rows,
        events
    }
}

test('reading the files is a small part of the bar that goes with their size', () => {
    const { progress, rows, events } = startLoad(true)
    const files = { total: 2, bytes: 1000 }
    progress.read({ ...files, completed: 0, bytesRead: 0 })
    progress.read({ ...files, completed: 1, bytesRead: 100, detail: 'small' })
    progress.read({ ...files, completed: 2, bytesRead: 1000, detail: 'large' })
    progress.report({
        key: 'progress.decode',
        fraction: 0,
        stepEnd: 1,
        rest: 9
    })

    assert.deepEqual(events, ['start progress.reading'])
    const [start, small, large, parser] = rows
    assert.equal(start.fraction, 0)
    assert.ok(Math.abs(small.fraction / large.fraction - 0.1) < 1e-9)
    assert.ok(large.fraction > 0 && large.fraction < 0.05)
    assert.equal(parser.fraction, large.fraction)
    // Even while a single file is read, the bar has a way to go.
    assert.equal(start.pace.stepEnd, large.fraction)
    assert.ok(start.pace.rest > 0)
    assert.deepEqual(
        [small.completed, small.total, small.detail],
        [1, 2, 'small']
    )
})

test('files without a size count one by one', () => {
    const { progress, rows } = startLoad(true)
    for (const completed of [0, 1, 2]) {
        progress.read({ completed, total: 2, bytesRead: 0, bytes: 0 })
    }

    const [start, half, end] = rows.map(({ fraction }) => fraction)
    assert.equal(start, 0)
    assert.ok(Math.abs(half / end - 0.5) < 1e-9)
})

test('the parser moves the rest of the bar', () => {
    const { progress, rows } = startLoad(true)
    const row = { key: 'progress.decode', detail: 'board', rest: 700 }
    progress.report({ ...row, fraction: 0.5, stepEnd: 0.75 })
    progress.report({ ...row, fraction: 1, stepEnd: 1 })

    const [half, end] = rows
    assert.ok(half.fraction > 0.5 && half.fraction < 0.52)
    assert.ok(half.pace.stepEnd > 0.75 && half.pace.stepEnd < 0.76)
    assert.equal(half.pace.rest, 700)
    assert.equal(half.detail, 'board')
    assert.equal(end.fraction, 1)
})

test('a load of downloaded files starts with the parser', () => {
    const { progress, rows, events } = startLoad()
    progress.report({
        key: 'progress.records',
        fraction: 0.25,
        stepEnd: 0.5,
        rest: 300,
        completed: 10,
        total: 40
    })

    assert.deepEqual(events, ['start progress.parsing'])
    assert.deepEqual(rows, [
        {
            key: 'progress.records',
            completed: 10,
            total: 40,
            detail: undefined,
            fraction: 0.25,
            pace: { stepEnd: 0.5, rest: 300 }
        }
    ])
})

test('a step without a place in the load only gets its name', () => {
    const { progress, rows } = startLoad(true)
    progress.report({ key: 'progress.parsing' })

    assert.equal(rows[0].key, 'progress.parsing')
    assert.equal(rows[0].fraction, undefined)
    assert.equal(rows[0].pace, undefined)
})

test('the bar is full when the view shows the documents', () => {
    const { progress, rows, events } = startLoad(true)
    progress.complete()
    progress.finish()

    assert.equal(rows[0].key, 'progress.importDone')
    assert.equal(rows[0].fraction, 1)
    assert.deepEqual(events, ['start progress.reading', 'finish'])
})
