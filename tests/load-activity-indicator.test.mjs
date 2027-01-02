import test from 'node:test'
import assert from 'node:assert/strict'
import { LoadActivityIndicator } from '../src/ui/LoadActivityIndicator.mjs'
import { LocalFileSelectionCollector } from '../src/ui/LocalFileSelectionCollector.mjs'
import { FakeLoadBar } from './helpers/FakeLoadBar.mjs'

/**
 * Starts a load on a page of its own.
 * @returns {{ bar: FakeLoadBar, job: { update: Function, finish: Function } }}
 */
function startLoad() {
    const bar = new FakeLoadBar()
    const activity = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now
    )

    return { bar, job: activity.start('reading') }
}

test('progress follows the active job and recovers after a newer view closes', () => {
    const bar = new FakeLoadBar()
    const activity = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now
    )
    activity.setFallback('opening')
    const parser = activity.start('parsing')
    parser.update('parsing', 2, 3, '', 0.6)
    bar.pass(200)
    assert.equal(bar.count.textContent, '60 % progress.overall')
    assert.equal(bar.progress.value, 0.6)
    assert.equal(bar.progress.max, 1)
    assert.equal(bar.position, 0.6)
    const scene = activity.start('rendering')
    bar.pass(20)
    assert.equal(bar.progress.value, 0)
    assert.equal(bar.position, 0)
    assert.equal(bar.count.textContent, '0 % progress.overall')
    parser.update('parsing', 0, 315, 'next-file', 0.5)
    bar.pass(20)
    assert.equal(bar.label.textContent, 'rendering')
    assert.equal(bar.position, 0)
    scene.finish()
    bar.pass(20)
    assert.equal(bar.label.textContent, 'parsing')
    assert.equal(bar.count.textContent, '60 % progress.overall')
    assert.equal(bar.position, 0.6)
    parser.finish()
    assert.equal(bar.label.textContent, 'opening')
    activity.setFallback('')
    scene.update('models', 1, 1)
    assert.equal(bar.node.hidden, true)
})

test('the bar and its number move on between two reports', () => {
    const { bar, job } = startLoad()
    job.update('decode', undefined, undefined, 'board', 0.1, {
        stepEnd: 0.9,
        rest: 9000
    })
    const numbers = []
    for (let second = 1; second <= 3; second++) {
        bar.pass(1000)
        numbers.push(Number.parseFloat(bar.count.textContent))
        assert.ok(Math.abs(bar.position - (0.1 + second / 10)) < 0.02)
        assert.ok(Math.abs(bar.progress.value - bar.position) < 0.02)
    }
    assert.ok(numbers.every((x, i) => Math.abs(x - 20 - 10 * i) < 2))
    // One course is enough for all this time.
    assert.equal(bar.courses.length, 1)
})

test('the bar moves on while the page is busy and does not go back afterwards', () => {
    const { bar, job } = startLoad()
    job.update('decode', undefined, undefined, 'board', 0.1, {
        stepEnd: 0.9,
        rest: 9000
    })
    bar.pass(1000)

    bar.block(2000)
    assert.ok(Math.abs(bar.position - 0.4) < 0.02)

    // This report has waited for the page, and the load has become slower.
    job.update('check', undefined, undefined, 'board', 0.25, {
        stepEnd: 0.5,
        rest: 30000
    })
    assert.equal(bar.label.textContent, 'check')
    const before = bar.position
    bar.pass(20)
    assert.ok(bar.position >= before)
    assert.ok(bar.position < before + 0.01)
    const shown = Number.parseFloat(bar.count.textContent) / 100
    assert.ok(Math.abs(shown - before) < 0.01)
})

test('a new name for the running step leaves the bar alone', () => {
    const { bar, job } = startLoad()
    job.update('decode', undefined, undefined, 'board', 0.1, {
        stepEnd: 0.9,
        rest: 9000
    })
    bar.pass(500)
    job.update('parsing')
    bar.pass(500)

    assert.equal(bar.label.textContent, 'parsing')
    assert.ok(Math.abs(bar.position - 0.2) < 0.02)
    assert.equal(bar.courses.length, 1)
})

test('the bar states no share before a step can tell how far it is', () => {
    const bar = new FakeLoadBar()
    const activity = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now
    )
    const isWaiting = () => bar.attributes.has('data-waiting')

    // A download, and then a search that only counts what it has found.
    activity.setFallback('downloading')
    bar.pass(20)
    assert.equal(isWaiting(), true)
    assert.equal(bar.progress.isIndeterminate, true)
    const job = activity.start('scanning')
    job.update('scanning', 12, 40)
    bar.pass(20)
    assert.equal(isWaiting(), true)
    assert.equal(bar.progress.isIndeterminate, true)

    // A share of zero is known, too.
    job.update('parsing', 0, 3, '', 0)
    bar.pass(20)
    assert.equal(isWaiting(), false)
    assert.equal(bar.progress.isIndeterminate, false)
    assert.equal(bar.progress.value, 0)

    job.finish()
    bar.pass(20)
    assert.equal(bar.label.textContent, 'downloading')
    assert.equal(isWaiting(), true)
})

test('the finished load fills the bar before it disappears', () => {
    const { bar, job } = startLoad()
    job.update('decode', undefined, undefined, 'board', 0.6, {
        stepEnd: 0.9,
        rest: 400
    })
    bar.pass(100)
    job.update('done', undefined, undefined, '', 1)
    bar.pass(200)

    assert.equal(bar.position, 1)
    assert.equal(bar.count.textContent, '100 % progress.overall')
    assert.equal(bar.node.hidden, false)
})

test('directory progress ends after enumeration fails and stays idle when the picker is cancelled', async () => {
    const events = []
    const activity = {
        start(key) {
            events.push(key)
            return { finish: () => events.push('finished') }
        }
    }
    const folder = {
        async *entries() {
            assert.deepEqual(events, ['progress.scanning'])
            throw new Error('Directory read failed')
        }
    }
    await assert.rejects(
        LocalFileSelectionCollector.collectFolderInputSelection({
            activity,
            windowRef: { showDirectoryPicker: async () => folder }
        }),
        /Directory read failed/
    )
    assert.deepEqual(events, ['progress.scanning', 'finished'])
    await LocalFileSelectionCollector.collectFolderInputSelection({
        activity,
        windowRef: {
            showDirectoryPicker: async () => {
                throw new Error('Aborted')
            }
        }
    })
    assert.equal(events.length, 2)
})

test('progress moves alongside the active loading message and into the toolbar after first frame', () => {
    const parser = FakeLoadBar.host(),
        scene = FakeLoadBar.host(),
        toolbar = FakeLoadBar.host()
    let loading = parser
    const bar = new FakeLoadBar({
        querySelector: (key) =>
            key === '.scene-3d__toolbar' ? toolbar : loading
    })
    const indicator = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now
    )
    const job = indicator.start('read')
    job.update('records', 12, 150, 'test.PcbDoc', 0.2)
    bar.pass(200)
    assert.equal(bar.node.parentElement, parser)
    assert.equal(bar.detail.textContent, '12 / 150 · test.PcbDoc')
    assert.equal(bar.count.textContent, '20 % progress.overall')
    loading = scene
    indicator.place()
    assert.equal(bar.node.parentElement, scene)
    loading = null
    indicator.place()
    assert.equal(bar.node.parentElement, toolbar)
    job.finish()
    assert.equal(bar.node.hidden, true)
})

test('progress leaves the tabs of a narrow window for the open view', () => {
    const placeIn = (width) => {
        const content = FakeLoadBar.host({ querySelector: () => null })
        const { node } = new FakeLoadBar(content)
        node.ownerDocument.defaultView.matchMedia = (query) => ({
            matches: width <= /\d+/.exec(query)[0]
        })
        new LoadActivityIndicator(node, (key) => key).start('parsing')
        return node.parentElement === content ? 'view' : 'tabs'
    }

    assert.equal(placeIn(375), 'view')
    assert.equal(placeIn(860), 'view')
    assert.equal(placeIn(861), 'tabs')
})

test('a hidden indicator is not searched a place for', () => {
    let searches = 0
    const host = FakeLoadBar.host()
    const { node } = new FakeLoadBar({
        querySelector() {
            searches += 1
            return host
        }
    })
    const activity = new LoadActivityIndicator(node, (key) => key)

    activity.place()
    assert.equal(searches, 0)

    const job = activity.start('parsing')
    assert.ok(searches > 0)
    assert.equal(node.parentElement, host)
    searches = 0
    activity.place()
    assert.ok(searches > 0)

    job.finish()
    searches = 0
    activity.place()
    assert.equal(searches, 0)
})

test('loading reports one interval across overlapping jobs and excludes the 100% hold', () => {
    const bar = new FakeLoadBar()
    const changes = []
    const activity = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now,
        (loading, fraction) => changes.push([loading, fraction])
    )
    activity.setFallback('opening')
    const first = activity.start('reading')
    const second = activity.start('rendering')
    second.update('rendering', 1, 1, '', 1)
    second.finish()
    activity.setFallback('')
    assert.deepEqual(changes, [
        [true, undefined],
        [true, 1],
        [true, undefined]
    ])
    first.finish()
    assert.equal(bar.node.hidden, false)
    assert.deepEqual(changes.slice(3), [[false, undefined]])
})

test('progress audio follows the visible fraction between reports without repeating a stationary value', () => {
    const bar = new FakeLoadBar()
    const changes = []
    const activity = new LoadActivityIndicator(
        bar.node,
        (key) => key,
        () => bar.now,
        (loading, fraction) => changes.push(fraction)
    )
    const job = activity.start('reading')
    job.update('reading', 1, 2, '', 0.1, { stepEnd: 0.9, rest: 9000 })
    assert.deepEqual(changes, [undefined, 0.1])
    bar.pass(1000)
    assert.ok(changes.length > 3)
    assert.equal(changes.at(-1), bar.progress.value)
    assert.ok(changes.at(-1) > 0.18)
    job.update('rendering', 1, 3, '', 0.52)
    const count = changes.length
    job.update('rendering', 2, 3, '', 0.52)
    assert.equal(changes.length, count)
    assert.equal(changes.at(-1), 0.52)
    job.finish()
    assert.equal(changes.at(-1), undefined)
})
