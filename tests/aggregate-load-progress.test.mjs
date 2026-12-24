import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadProjectProgress } from '../src/core/ecad/EcadProjectProgress.mjs'
import { SceneRenderProgress } from '../src/ui/SceneRenderProgress.mjs'

test('parser weights differently sized files and includes concurrently parsed formats', () => {
    const source = (name, bytes) => ({ name, buffer: new ArrayBuffer(bytes) })
    const progress = new EcadProjectProgress([
        [source('a', 10), source('b', 90)],
        [source('c', 100)]
    ])
    assert.equal(
        progress.update(0, { completed: 1, total: 2, detail: 'a' }),
        0.05
    )
    assert.equal(progress.finish(1), 0.55)
    const inner = progress.update(0, {
        completed: 1,
        total: 2,
        detail: 'b',
        document: { phase: 'records', completed: 50, total: 100 }
    })
    assert.ok(inner > 0.55 && inner < 1)
    assert.equal(progress.finish(0), 1)
})

/**
 * Collects the progress after each event of a 3D view.
 * @param {object[]} rows Progress events.
 * @returns {number[]} Finished shares.
 */
function followScene(rows) {
    const progress = new SceneRenderProgress()
    return rows.map((row) => progress.update(row))
}

test('the progress of a scene follows the loading time that the view estimates', () => {
    const [start, half, end] = followScene([
        { stage: 'board', overall: 0 },
        { stage: 'models', completed: 65, total: 66, overall: 0.5 },
        { stage: 'models', completed: 66, total: 66, overall: 1 }
    ])
    assert.equal(start, 0)
    assert.ok(Math.abs(half - end / 2) < 1e-9)
    assert.ok(end > 0.95 && end < 1)
})

test('the bar of a scene moves on through all steps and is full with the finished view', () => {
    const values = followScene([
        { stage: 'modelSearch', completed: 1, total: 2 },
        { stage: 'modelSearch', completed: 2, total: 2 },
        { stage: 'bodies', completed: 2, total: 8 },
        { stage: 'bodies', completed: 8, total: 8 },
        { stage: 'placements', completed: 5, total: 5 },
        { stage: 'drills', completed: 5, total: 10, overall: 0.1 },
        { stage: 'silkscreen', completed: 50, total: 200, overall: 0.2 },
        {
            stage: 'models',
            completed: 0,
            total: 20,
            background: true,
            overall: 0.3
        },
        {
            stage: 'models',
            completed: 0,
            total: 20,
            model: 'connector.step',
            overall: 0.6
        },
        { stage: 'models', completed: 20, total: 20, overall: 1 },
        { stage: 'complete', overall: 1 }
    ])
    assert.ok(values[0] > 0)
    assert.ok(values.every((x, i) => !i || x > values[i - 1]))
    assert.ok(values.at(-2) < 1)
    assert.equal(values.at(-1), 1)
})

test('the bar of a scene neither jumps back nor fails without parts to count', () => {
    const values = followScene([
        { stage: 'bodies', completed: 8, total: 8 },
        { stage: 'placements', completed: 0, total: 0 },
        { stage: 'board', overall: 0 },
        { stage: 'drills', completed: 4, total: 4, overall: 0.4 },
        { stage: 'artwork', overall: 0.3 }
    ])
    assert.ok(values.every((x, i) => x > 0 && (!i || x >= values[i - 1])))
})
