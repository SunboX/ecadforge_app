import assert from 'node:assert/strict'
import test from 'node:test'
import { LazyScene3dController } from '../../src/ui/LazyScene3dController.mjs'

/**
 * Defers promise settlement until a test chooses to resolve it.
 * @returns {{ promise: Promise<any>, resolve: (value: any) => void, reject: (error: Error) => void }}
 */
function createDeferred() {
    let resolve
    let reject
    const promise = new Promise((nextResolve, nextReject) => {
        resolve = nextResolve
        reject = nextReject
    })

    return { promise, resolve, reject }
}

/**
 * Flushes queued promise continuations.
 * @returns {Promise<void>}
 */
async function flushPromises() {
    await Promise.resolve()
    await Promise.resolve()
}

/**
 * Verifies queued 3D selections are replayed after the real runtime loads.
 */
test('LazyScene3dController replays the latest selection after runtime loading', async () => {
    const deferred = createDeferred()
    const createdControllers = []
    const documentModel = { pcb: {} }
    const viewportNode = {}
    const options = {}
    const controller = new LazyScene3dController(
        viewportNode,
        documentModel,
        options,
        () => deferred.promise
    )

    controller.setSelectedComponent('C1')
    controller.setSelectedComponent('U2')
    deferred.resolve((nextViewportNode, nextDocumentModel, nextOptions) => {
        const runtimeController = {
            viewportNode: nextViewportNode,
            documentModel: nextDocumentModel,
            options: nextOptions,
            selectedComponents: [],
            setSelectedComponent(componentKey) {
                this.selectedComponents.push(componentKey)
            },
            dispose() {}
        }
        createdControllers.push(runtimeController)
        return runtimeController
    })
    await flushPromises()

    assert.equal(controller.getDocumentModel(), documentModel)
    assert.equal(createdControllers.length, 1)
    assert.equal(createdControllers[0].viewportNode, viewportNode)
    assert.equal(createdControllers[0].documentModel, documentModel)
    assert.equal(createdControllers[0].options, options)
    assert.deepEqual(createdControllers[0].selectedComponents, ['U2'])
})

test('LazyScene3dController forwards only the final net during loading and every later change', async () => {
    for (const finalNet of ['/A-B', '']) {
        const deferred = createDeferred()
        const shown = []
        const controller = new LazyScene3dController(
            {},
            { pcb: {} },
            {},
            () => deferred.promise
        )
        controller.setSelectedNet('GND')
        controller.setSelectedNet(finalNet)
        deferred.resolve(() => ({
            setSelectedNet: (name) => shown.push(name)
        }))
        await flushPromises()
        assert.deepEqual(shown, [finalNet])
        controller.setSelectedNet('VCC')
        controller.setSelectedNet('')
        assert.deepEqual(shown, [finalNet, 'VCC', ''])
    }
})

/**
 * Verifies disposal before the runtime import resolves prevents scene creation.
 */
test('LazyScene3dController skips runtime construction after disposal', async () => {
    const deferred = createDeferred()
    let createCount = 0
    const controller = new LazyScene3dController(
        {},
        { pcb: {} },
        {},
        () => deferred.promise
    )

    controller.dispose()
    deferred.resolve(() => {
        createCount += 1
        return { dispose() {} }
    })
    await flushPromises()

    assert.equal(createCount, 0)
})

/**
 * Verifies a selection moves the view only once the scene is on screen.
 */
test('LazyScene3dController centers selections of a mounted scene only', async () => {
    const deferred = createDeferred()
    const selections = []
    const controller = new LazyScene3dController(
        {},
        { pcb: {} },
        {},
        () => deferred.promise
    )

    controller.setSelectedComponent('C1', { center: true })
    deferred.resolve(() => ({
        setSelectedComponent(componentKey, options) {
            selections.push([componentKey, options?.center === true])
        },
        dispose() {}
    }))
    await flushPromises()
    controller.setSelectedComponent('U2', { center: true })
    controller.setSelectedComponent('U3')

    assert.deepEqual(selections, [
        ['C1', false],
        ['U2', true],
        ['U3', false]
    ])
})

/**
 * Verifies a change of the language reaches the runtime in every loading state.
 */
test('LazyScene3dController refreshes texts now or once the runtime has loaded', async () => {
    const deferred = createDeferred()
    let refreshCount = 0
    const controller = new LazyScene3dController(
        {},
        { pcb: {} },
        {},
        () => deferred.promise
    )

    controller.refreshTexts()
    controller.refreshTexts()
    deferred.resolve(() => ({
        refreshTexts: () => (refreshCount += 1),
        dispose() {}
    }))
    await flushPromises()
    assert.equal(refreshCount, 1)

    controller.refreshTexts()
    assert.equal(refreshCount, 2)
    controller.dispose()
    assert.doesNotThrow(() => controller.refreshTexts())
})

/**
 * Verifies the indicator names the model that takes longer to read.
 */
test('LazyScene3dController shows the part of the view that loads and the model that is read', async () => {
    const updates = []
    let report
    new LazyScene3dController(
        {},
        { pcb: {} },
        {
            activity: {
                start: () => ({
                    update: (...values) => updates.push(values),
                    finish() {}
                }),
                place() {}
            }
        },
        async () => (viewportNode, documentModel, options) => {
            report = options.onProgress
            return { dispose() {} }
        }
    )
    await flushPromises()

    const models = { stage: 'models', completed: 2, total: 3 }
    report({ stage: 'artwork', overall: 0.1 })
    report({
        ...models,
        model: 'connector.step',
        background: true,
        overall: 0.2
    })
    report({ ...models, model: 'connector.step', overall: 0.3 })
    report({ ...models, completed: 3, overall: 1 })

    assert.deepEqual(
        updates.map(([key, completed, total, detail]) => [
            key,
            completed,
            total,
            detail || ''
        ]),
        [
            ['progress.artwork', undefined, undefined, ''],
            ['progress.artwork', undefined, undefined, '2 / 3 3D models'],
            ['progress.models', 2, 3, 'connector.step'],
            ['progress.models', 3, 3, '']
        ]
    )
    const shares = updates.map((values) => values[4])
    assert.ok(shares.every((x, i) => x > 0 && (!i || x > shares[i - 1])))
})
