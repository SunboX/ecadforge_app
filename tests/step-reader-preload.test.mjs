import assert from 'node:assert/strict'
import test from 'node:test'
import { StepReaderPreload } from '../src/StepReaderPreload.mjs'

const prefix = '/releases/1.2.3-0123456789ab/chunks/'
const paths = [prefix + 'a.mjs', prefix + 'b.mjs']
const models = [{ relativePath: 'a/foo.StP' }, { relativePath: 'a/bar.step' }]

/**
 * @param {string[]} files Hints emitted by a static build.
 * @param {object} [navigator] Browser connection information.
 * @returns {object} Page with one list of STEP dependencies.
 */
function page(files, navigator = {}) {
    return {
        navigator,
        document: {
            querySelector: (selector) =>
                selector ===
                'script[data-step-modules][type="application/json"]'
                    ? { textContent: JSON.stringify(files) }
                    : null
        }
    }
}

test('STEP hints are read once in order and wait for each body', async () => {
    const calls = []
    let finish
    const fetcher = async (url, options) => {
        calls.push({ url, options })
        return {
            ok: true,
            arrayBuffer: () =>
                url === paths[0]
                    ? new Promise((resolve) => (finish = resolve))
                    : new ArrayBuffer(1)
        }
    }
    const pending = StepReaderPreload.prepare(models, fetcher, page(paths))
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(calls.length, 1)
    finish(new ArrayBuffer(1))
    await pending
    assert.deepEqual(
        calls.map(({ url }) => url),
        paths
    )
    for (const { options } of calls) {
        assert.equal(options.cache, 'force-cache')
        assert.equal(options.mode, 'same-origin')
        assert.equal(options.redirect, 'error')
        assert.equal(options.priority, 'low')
    }
})

test('no speculative requests for other formats, local pages, offline or data saver mode', async () => {
    const calls = []
    const fetcher = (url) => calls.push(url)
    await StepReaderPreload.prepare(
        [{ relativePath: 'part.wrl' }],
        fetcher,
        page(paths)
    )
    await StepReaderPreload.prepare([], fetcher, page(paths))
    await StepReaderPreload.prepare(models, fetcher, {})
    await StepReaderPreload.prepare(
        models,
        fetcher,
        page(paths, { onLine: false })
    )
    await StepReaderPreload.prepare(
        models,
        fetcher,
        page(paths, { connection: { saveData: true } })
    )
    for (const url of [
        '//site.test/user.mjs',
        prefix + '../other.mjs',
        '/api/endpoint',
        prefix + 'x.mjs?extra'
    ]) {
        await StepReaderPreload.prepare(models, fetcher, page([url]))
    }
    assert.deepEqual(calls, [])
})

test('a failed reader download leaves further loads to the normal worker', async () => {
    for (const result of [
        { ok: false },
        {
            ok: true,
            arrayBuffer: async () => {
                throw new Error('partial body')
            }
        }
    ]) {
        const calls = []
        await StepReaderPreload.prepare(
            models,
            async (url) => {
                calls.push(url)
                return result
            },
            page(paths)
        )
        assert.deepEqual(calls, [paths[0]])
    }
})
