import assert from 'node:assert/strict'
import test from 'node:test'
import { WebMcpAdapter } from '../../../src/core/webmcp/WebMcpAdapter.mjs'
import { WebMcpFeedback } from '../../../src/core/webmcp/WebMcpFeedback.mjs'
import { WebMcpRuntimeLoader } from '../../../src/core/webmcp/WebMcpRuntimeLoader.mjs'

/** Records calls to a context that, like the browser, requires unique tool names. */
function createContext() {
    const tools = new Map()
    const attempts = []
    return {
        tools,
        attempts,
        /** Publish one descriptor after an asynchronous browser check. */
        async registerTool(tool) {
            attempts.push(tool.name)
            await Promise.resolve()
            if (tools.has(tool.name)) {
                throw new DOMException('Duplicate name', 'InvalidStateError')
            }
            tools.set(tool.name, tool)
        }
    }
}

/** Starts the app catalog with a local recorder and no network access. */
function provider(modelContext, getSnapshot = () => ({ documents: [] })) {
    const events = []
    const adapter = new WebMcpAdapter({
        modelContext,
        getSnapshot,
        feedback: new WebMcpFeedback(),
        analytics: {
            track: (name, properties) => events.push({ name, properties })
        }
    })
    return { adapter, events }
}

test('a document that denies tools neither registers nor loads a bridge', async () => {
    for (const key of ['permissionsPolicy', 'featurePolicy']) {
        for (const context of [createContext(), null]) {
            const environment = {
                window: {},
                document: {
                    modelContext: context,
                    [key]: {
                        features: () => ['tools'],
                        allowsFeature: (name) => name !== 'tools'
                    }
                }
            }
            let imports = 0
            const runtime = await WebMcpRuntimeLoader.initialize(environment, {
                importer: async () => ++imports
            })
            assert.deepEqual(runtime, { available: false, imported: false })
            assert.equal(imports, 0)
            assert.equal(environment.window.__webModelContextOptions, undefined)
            const { adapter, events } = provider(context)
            assert.deepEqual(await adapter.initialize(runtime), {
                available: false,
                registered: 0,
                failed: 0
            })
            assert.deepEqual(context?.attempts ?? [], [])
            assert.deepEqual(
                events.map((event) => event.name),
                ['webmcp_unavailable']
            )
        }
    }
})

test('an unknown policy feature or inaccessible policy does not disable native registration', async () => {
    for (const features of [
        () => ['tool-composition'],
        () => {
            throw new Error('No policy information')
        }
    ]) {
        const modelContext = createContext()
        const document = {
            modelContext,
            featurePolicy: { features, allowsFeature: () => false }
        }
        const runtime = await WebMcpRuntimeLoader.initialize({ document })
        assert.deepEqual(runtime, { available: true, imported: false })
        const { adapter } = provider(modelContext)
        const result = await adapter.initialize(runtime)
        assert.equal(result.failed, 0)
        assert.ok(modelContext.tools.has('submit_agent_feedback'))
    }
})

test('a browser denying access at registration stops after the first rejection', async () => {
    let attempts = 0
    const { adapter, events } = provider({
        /** Simulate a runtime without introspectable permissions policy. */
        async registerTool() {
            attempts++
            throw new DOMException('Private detail', 'NotAllowedError')
        }
    })
    const result = await adapter.initialize({ available: true })
    assert.deepEqual(result, { available: false, registered: 0, failed: 1 })
    assert.equal(attempts, 1)
    assert.deepEqual(
        events.map((event) => event.name),
        ['webmcp_unavailable']
    )
    assert.equal(events[0].properties.failedCount, 1)
    assert.doesNotMatch(JSON.stringify(events), /Private detail/)
})

test('concurrent and repeated startup publish each app tool once and use the current session', async () => {
    const context = createContext()
    const original = provider(context)
    const [first, second] = await Promise.all([
        original.adapter.initialize(),
        original.adapter.initialize()
    ])
    assert.equal(first.failed, 0)
    assert.deepEqual(second, first)
    assert.equal(context.attempts.length, context.tools.size)
    const list = context.tools.get('list_designs')
    assert.deepEqual(await list.execute(), [])

    const current = provider(context, () => ({
        activeDocumentId: 'new',
        documents: [
            {
                id: 'new',
                documentModel: { kind: 'schematic', fileName: 'test.SchDoc' }
            }
        ]
    }))
    assert.deepEqual(await current.adapter.initialize(), first)
    assert.equal(context.attempts.length, first.registered)
    assert.equal((await list.execute())[0].id, 'new')
    assert.equal(current.events.at(-1).name, 'webmcp_tool_called')
})

test('a foreign tool collision remains a real failure and only that tool is retried', async () => {
    const context = createContext()
    const foreign = { name: 'list_designs' }
    context.tools.set(foreign.name, foreign)
    const { adapter, events } = provider(context)
    const first = await adapter.initialize()
    assert.equal(first.failed, 1)
    assert.equal(context.tools.get(foreign.name), foreign)
    assert.ok(context.tools.has('submit_agent_feedback'))
    assert.equal(events[0].name, 'webmcp_tool_registration_failed')
    assert.equal(events[0].properties.methodName, foreign.name)
    context.tools.delete(foreign.name)
    context.attempts.length = 0
    const second = await adapter.initialize()
    assert.equal(second.failed, 0)
    assert.equal(second.registered, first.registered + 1)
    assert.deepEqual(context.attempts, [foreign.name])
})

test('a second loader pass keeps the bridge transport and its MCP envelopes', async () => {
    const context = createContext()
    const document = {}
    const environment = { document, window: {} }
    const first = await WebMcpRuntimeLoader.initialize(environment, {
        importer: async () => {
            document.modelContext = context
        }
    })
    await provider(context).adapter.initialize(first)
    const { WebMcpRuntimeLoader: secondLoader } =
        await import('../../../src/core/webmcp/WebMcpRuntimeLoader.mjs?second')
    const second = await secondLoader.initialize(environment)
    assert.deepEqual(second, { available: true, imported: true })
    await provider(context).adapter.initialize(second)
    const result = await context.tools.get('list_designs').execute()
    assert.deepEqual(result.content, [{ type: 'text', text: '[]' }])
    assert.equal(result.isError, false)
    assert.equal(context.attempts.length, context.tools.size)
})

test('a second module URL shares the page registrations but a new context starts empty', async () => {
    const { WebMcpAdapter: SecondAdapter } =
        await import('../../../src/core/webmcp/WebMcpAdapter.mjs?second')
    const context = createContext()
    const first = await provider(context).adapter.initialize()
    for (const modelContext of [context, createContext()]) {
        const second = new SecondAdapter({
            modelContext,
            getSnapshot: () => ({ documents: [] }),
            feedback: new WebMcpFeedback()
        })
        assert.deepEqual(await second.initialize(), first)
        assert.equal(modelContext.attempts.length, first.registered)
        assert.equal(modelContext.tools.size, first.registered)
    }
})
