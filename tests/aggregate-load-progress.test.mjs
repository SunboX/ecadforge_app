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

test('one renderer fraction includes overlapping geometry and model work until the final frame', () => {
    const progress = new SceneRenderProgress()
    const rows = [
        { stage: 'bodies', completed: 2, total: 8 },
        {
            stage: 'board',
            work: { board: 10, artwork: 200, copper: 300, models: 20 }
        },
        { stage: 'drills', completed: 5, total: 10 },
        { stage: 'artwork' },
        { stage: 'silkscreen', completed: 50, total: 200 },
        { stage: 'models', completed: 10, total: 20, background: true },
        { stage: 'silkscreen', completed: 90, total: 200 },
        { stage: 'copper' },
        { stage: 'tracks', completed: 60, total: 100 },
        { stage: 'pads', completed: 80, total: 120 },
        { stage: 'models', completed: 18, total: 20 },
        { stage: 'models', completed: 20, total: 20 }
    ]
    const values = rows.map((row) => progress.update(row))
    assert.ok(values.every((x, i) => x < 1 && (!i || x > values[i - 1])))
    assert.equal(progress.update({ stage: 'complete' }), 1)
})
