import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene3dViewAhead } from '../src/Scene3dViewAhead.mjs'

/**
 * Counts the workers that a view gets, and lets their scenes be answered by hand.
 * @returns {{ ahead: Scene3dViewAhead, clients: object[] }}
 */
function createAhead() {
    const clients = []
    const ahead = new Scene3dViewAhead(() => {
        const client = {
            requests: [],
            disposals: 0,
            prepareScene: (documentModel, sessionAssets, onProgress) =>
                new Promise((resolve, reject) => {
                    client.requests.push({
                        documentModel,
                        sessionAssets,
                        onProgress,
                        resolve,
                        reject
                    })
                }),
            dispose: () => (client.disposals += 1)
        }
        clients.push(client)
        return client
    })
    return { ahead, clients }
}

const BOARD = { name: 'board' }
const OTHER = { name: 'other' }
const MESSAGE = { name: 'message' }
/** @returns {object[]} New rows for the same file, like every state has them. */
const files = () => [{ name: 'part.wrl', format: 'wrl' }]

test('a view gets the scene that was prepared for it', async () => {
    const { ahead, clients } = createAhead()
    ahead.start()
    ahead.prepare(BOARD, files(), MESSAGE)
    ahead.prepare(BOARD, files(), MESSAGE)
    assert.equal(clients.length, 1)
    const [client] = clients
    assert.equal(client.requests.length, 1)
    assert.equal(client.requests[0].documentModel, MESSAGE)
    assert.deepEqual(client.requests[0].sessionAssets, files())
    // Nobody shows the progress yet.
    client.requests[0].onProgress({ stage: 'bodies', completed: 1 })

    const view = ahead.take(BOARD)
    assert.equal(view.client, client)
    const rows = []
    const scene = view.takeScene(files(), (row) => rows.push(row))
    client.requests[0].onProgress({ stage: 'bodies', completed: 2 })
    client.requests[0].resolve('scene')
    assert.equal(await scene, 'scene')
    assert.deepEqual(rows, [{ stage: 'bodies', completed: 2 }])

    // The view owns its scene, so it builds the next one on its own.
    assert.equal(view.takeScene(files()), null)
    assert.equal(client.disposals, 0)
    ahead.take(BOARD)
    assert.equal(clients.length, 2)
})

test('a scene with other files is not used', () => {
    const { ahead } = createAhead()
    ahead.prepare(BOARD, files(), MESSAGE)
    const view = ahead.take(BOARD)
    assert.equal(view.takeScene([...files(), { name: 'more.wrl' }]), null)
    assert.equal(view.takeScene(files()), null)
})

test('a view does not wait for the scene of another board', () => {
    const { ahead, clients } = createAhead()
    ahead.prepare(OTHER, [], MESSAGE)
    const view = ahead.take(BOARD)
    assert.equal(clients.length, 2)
    assert.equal(clients[0].disposals, 1)
    assert.equal(view.client, clients[1])
    assert.equal(view.takeScene([]), null)

    ahead.prepare(BOARD, [], MESSAGE)
    ahead.prepare(OTHER, [], MESSAGE)
    assert.deepEqual(
        clients.map(({ disposals }) => disposals),
        [1, 0, 1, 0]
    )
})

test('a scene that nobody takes is dropped after a while', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { ahead, clients } = createAhead()
    ahead.prepare(BOARD, [], MESSAGE)
    t.mock.timers.tick(20000)
    ahead.prepare(BOARD, [], MESSAGE)
    t.mock.timers.tick(20000)
    assert.equal(clients[0].disposals, 0)
    t.mock.timers.tick(10000)
    assert.equal(clients[0].disposals, 1)
    assert.equal(ahead.take(BOARD).takeScene([]), null)

    // The scene of an open view stays.
    ahead.prepare(BOARD, [], MESSAGE)
    ahead.take(BOARD)
    t.mock.timers.tick(60000)
    assert.equal(clients.at(-1).disposals, 0)
})

test('a scene that fails ahead is a matter of the view that takes it', async (t) => {
    const unhandled = t.mock.fn()
    process.on('unhandledRejection', unhandled)
    try {
        const { ahead, clients } = createAhead()
        ahead.prepare(BOARD, [], MESSAGE)
        clients[0].requests[0].reject(new Error('No scene.'))
        await new Promise((resolve) => setImmediate(resolve))
        await assert.rejects(ahead.take(BOARD).takeScene([]), /No scene\./)
        assert.equal(unhandled.mock.callCount(), 0)
    } finally {
        process.off('unhandledRejection', unhandled)
    }
})
