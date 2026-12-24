import test from 'node:test'
import assert from 'node:assert/strict'
import { LoadActivityIndicator } from '../src/ui/LoadActivityIndicator.mjs'
import { LocalFileSelectionCollector } from '../src/ui/LocalFileSelectionCollector.mjs'

test('progress follows the active job and recovers after a newer view closes', () => {
    const label = {},
        count = {}
    const bar = {
        removeAttribute(key) {
            delete this[key]
        }
    }
    const nodes = {
        '[data-load-label]': label,
        '[data-load-count]': count,
        progress: bar
    }
    const node = { hidden: true, querySelector: (key) => nodes[key] }
    const activity = new LoadActivityIndicator(node, (key) => key)
    activity.setFallback('opening')
    const parser = activity.start('parsing')
    parser.update('parsing', 2, 3, '', 0.6)
    assert.equal(count.textContent, '60 % progress.overall')
    assert.equal(bar.value, 0.6)
    assert.equal(bar.max, 1)
    const scene = activity.start('rendering')
    assert.equal(bar.value, 0)
    assert.equal(count.textContent, '0 % progress.overall')
    parser.update('parsing', 0, 315, 'next-file', 0.5)
    assert.equal(label.textContent, 'rendering')
    scene.finish()
    assert.equal(label.textContent, 'parsing')
    assert.equal(count.textContent, '60 % progress.overall')
    parser.finish()
    assert.equal(label.textContent, 'opening')
    activity.setFallback('')
    scene.update('models', 1, 1)
    assert.equal(node.hidden, true)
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
    const label = {},
        count = {},
        detail = {}
    const bar = {
        removeAttribute(key) {
            delete this[key]
        }
    }
    const node = {
        hidden: true,
        isConnected: true,
        querySelector(key) {
            return {
                '[data-load-label]': label,
                '[data-load-count]': count,
                '[data-load-detail]': detail,
                progress: bar
            }[key]
        }
    }
    const host = () => ({
        appendChild(child) {
            child.parentElement = this
        }
    })
    const home = host(),
        parser = host(),
        scene = host(),
        toolbar = host()
    let loading = parser
    const content = {
        querySelector: (key) =>
            key === '.scene-3d__toolbar' ? toolbar : loading
    }
    node.parentElement = home
    node.ownerDocument = { getElementById: () => content }
    const indicator = new LoadActivityIndicator(node, (key) => key)
    const job = indicator.start('read')
    job.update('records', 12, 150, 'test.PcbDoc', 0.2)
    assert.equal(node.parentElement, parser)
    assert.equal(detail.textContent, '12 / 150 · test.PcbDoc')
    assert.equal(count.textContent, '20 % progress.overall')
    loading = scene
    indicator.place()
    assert.equal(node.parentElement, scene)
    loading = null
    indicator.place()
    assert.equal(node.parentElement, toolbar)
    job.finish()
    assert.equal(node.hidden, true)
})

test('progress leaves the tabs of a narrow window for the open view', () => {
    const host = () => ({
        appendChild(child) {
            child.parentElement = this
        }
    })
    const placeIn = (width) => {
        const home = host()
        const content = Object.assign(host(), { querySelector: () => null })
        const node = {
            hidden: true,
            isConnected: true,
            parentElement: home,
            ownerDocument: {
                defaultView: {
                    matchMedia: (query) => ({
                        matches: width <= /\d+/.exec(query)[0]
                    })
                },
                getElementById: () => content
            },
            querySelector: () => ({})
        }
        new LoadActivityIndicator(node, (key) => key).start('parsing')
        return node.parentElement === content ? 'view' : 'tabs'
    }

    assert.equal(placeIn(375), 'view')
    assert.equal(placeIn(860), 'view')
    assert.equal(placeIn(861), 'tabs')
})

test('a hidden indicator is not searched a place for', () => {
    let searches = 0
    const nodes = {
        '[data-load-label]': {},
        '[data-load-count]': {},
        progress: {}
    }
    const host = { appendChild: (child) => (child.parentElement = host) }
    const content = {
        querySelector() {
            searches += 1
            return host
        }
    }
    const node = {
        hidden: true,
        isConnected: true,
        parentElement: {},
        ownerDocument: { getElementById: () => content },
        querySelector: (key) => nodes[key]
    }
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
