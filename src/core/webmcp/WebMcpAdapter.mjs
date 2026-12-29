import { WebMcpToolRegistry } from './WebMcpToolRegistry.mjs'
import { WebMcpTelemetry } from './WebMcpTelemetry.mjs'
import { WebMcpRegistrations } from './WebMcpRegistrations.mjs'

/**
 * Registers loaded-session WebMCP tools with the native browser API.
 */
export class WebMcpAdapter {
    /** @type {WebMcpTelemetry} */
    #telemetry

    /** @type {object | null | undefined} Explicit override, if supplied. */
    #modelContext

    /** @type {WeakMap<object, WebMcpRegistrations> | undefined} */
    #customRegistrations

    /** @type {WebMcpToolRegistry} */
    #registry

    /** @type {object | undefined} Optional explicit feedback tool provider. */
    #feedback

    /**
     * @param {{ getSnapshot: () => object, modelContext?: object | null, registry?: WebMcpToolRegistry, analytics?: { track?: (eventName: string, properties?: object) => void } | null, feedback?: import('./WebMcpFeedback.mjs').WebMcpFeedback, appVersion?: string, now?: () => number, pageSessionId?: string }} dependencies Dependencies.
     */
    constructor(dependencies = {}) {
        this.#telemetry = new WebMcpTelemetry(dependencies)
        this.#feedback = dependencies?.feedback
        this.#modelContext = dependencies?.modelContext
        // An injected catalog cannot claim names registered by the app.
        if (dependencies?.registry) this.#customRegistrations = new WeakMap()
        this.#registry =
            dependencies?.registry ||
            new WebMcpToolRegistry({
                getSnapshot: dependencies?.getSnapshot,
                appVersion: dependencies?.appVersion
            })
    }

    /**
     * Registers tools when WebMCP runtime support is available.
     * @param {{ available?: boolean, imported?: boolean }} [runtime] Loader result.
     * @returns {Promise<{ available: boolean, registered: number, failed: number }>}
     */
    async initialize(runtime = {}) {
        this.#telemetry.setRuntime(runtime)
        if (runtime.available === false) return this.#unavailable()
        const context =
            this.#modelContext === undefined
                ? globalThis.document?.modelContext
                : this.#modelContext
        if (typeof context?.registerTool !== 'function')
            return this.#unavailable()

        let registered = 0
        let failed = 0
        const apiForm = WebMcpAdapter.#apiForm(context)
        const fallback = runtime.imported === true
        const tools = [...this.#registry.getTools()]
        // The oldest positional API cannot carry consequential-action annotations.
        if (this.#feedback && apiForm !== 'legacy_positional') {
            tools.push(
                this.#feedback.createTool(tools.map((tool) => tool.name))
            )
        }
        for (const tool of tools) {
            try {
                await this.#registerTool(context, tool, apiForm, fallback)
                registered += 1
            } catch (error) {
                failed += 1
                // Browsers without policy introspection can reject the API on
                // first use. Duplicate names and schema errors remain per-tool.
                if (
                    registered === 0 &&
                    apiForm === 'object' &&
                    error instanceof DOMException &&
                    error.name === 'NotAllowedError'
                ) {
                    return this.#unavailable(apiForm, failed)
                }
                this.#track('webmcp_tool_registration_failed', {
                    methodName: tool.name,
                    apiForm,
                    resultStatus: 'error',
                    errorBucket: 'registration_failed'
                })
            }
        }

        this.#track('webmcp_available', {
            apiForm,
            resultStatus: failed === 0 ? 'success' : 'error',
            registeredCount: registered,
            failedCount: failed
        })

        return { available: true, registered, failed }
    }

    /**
     * Reports one unavailable runtime even when registerTool was exposed.
     * @param {string} [apiForm] API that rejected registration, if attempted.
     * @param {number} [failed] Actual rejected attempts.
     * @returns {{ available: false, registered: number, failed: number }}
     */
    #unavailable(apiForm, failed = 0) {
        this.#track('webmcp_unavailable', {
            ...(apiForm ? { apiForm } : {}),
            resultStatus: 'unavailable',
            errorBucket: 'runtime_unavailable',
            registeredCount: 0,
            failedCount: failed
        })
        return { available: false, registered: 0, failed }
    }

    /**
     * Registers one tool using the available browser signature.
     * @param {object} context Browser model context.
     * @param {{ name: string, description: string, inputSchema: object, annotations?: object, handler: (args: object, executionOptions?: object) => unknown }} tool Tool definition.
     * @param {string} apiForm Browser API form.
     * @param {boolean} fallback Whether the bridge expects MCP envelopes.
     * @returns {Promise<void>}
     */
    async #registerTool(context, tool, apiForm, fallback) {
        if (apiForm === 'object') {
            const registrations = WebMcpRegistrations.forContext(
                context,
                this.#customRegistrations
            )
            await registrations.publish(
                this.#toNativeTool(tool, apiForm, fallback)
            )
            return
        }

        const handler = this.#toLegacyHandler(tool, apiForm)
        if (apiForm === 'legacy_positional') {
            await context.registerTool(
                tool.name,
                tool.description,
                tool.inputSchema,
                handler
            )
            return
        }

        await context.registerTool(
            tool.name,
            {
                description: tool.description,
                inputSchema: tool.inputSchema,
                annotations: tool.annotations
            },
            handler
        )
    }

    /**
     * Returns a stable label for the native WebMCP registration signature.
     * @param {object} context Browser model context.
     * @returns {string}
     */
    static #apiForm(context) {
        if (context.registerTool.length <= 2) {
            return 'object'
        }

        if (context.registerTool.length >= 4) {
            return 'legacy_positional'
        }

        return 'legacy_descriptor'
    }

    /**
     * Converts one registry tool to the current object-form WebMCP API.
     * @param {{ name: string, description: string, inputSchema: object, outputSchema?: object, annotations?: object, handler: (args: object) => unknown }} tool Tool definition.
     * @param {string} apiForm Browser API form.
     * @param {boolean} fallback Whether the bridge expects MCP envelopes.
     * @returns {{ name: string, description: string, inputSchema: object, outputSchema?: object, annotations?: object, execute: (args?: object, callbackOptions?: object) => Promise<unknown> }}
     */
    #toNativeTool(tool, apiForm, fallback) {
        return {
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
            // MCP structured content requires an object root. A bare array
            // continues to travel as JSON text on that transport.
            ...(tool.outputSchema &&
            (!fallback || tool.outputSchema.type === 'object')
                ? { outputSchema: tool.outputSchema }
                : {}),
            annotations: tool.annotations,
            execute: async (args = {}, callbackOptions = {}) => {
                const result = await this.#trackToolCall(
                    tool,
                    apiForm,
                    args || {},
                    WebMcpAdapter.#executionOptions(callbackOptions)
                )
                // MCP-B wraps plain objects as successful MCP results. Supply an
                // explicit envelope so application failures stay failures on the wire.
                return fallback
                    ? WebMcpAdapter.#formatResult(result, true)
                    : result
            }
        }
    }

    /**
     * Builds a handler for older positional browser APIs.
     * @param {{ handler: (args: object, executionOptions?: object) => object }} tool Tool definition.
     * @param {string} apiForm Browser API form.
     * @returns {(args?: object, callbackOptions?: object) => Promise<{ content: { type: 'text', text: string }[] }>}
     */
    #toLegacyHandler(tool, apiForm) {
        return async (args = {}, callbackOptions = {}) => {
            return WebMcpAdapter.#formatResult(
                await this.#trackToolCall(
                    tool,
                    apiForm,
                    args || {},
                    WebMcpAdapter.#executionOptions(callbackOptions)
                )
            )
        }
    }

    /**
     * Executes one tool while emitting privacy-safe method-call analytics.
     * @param {{ name: string, handler: (args: object, executionOptions?: object) => unknown }} tool Tool definition.
     * @param {string} apiForm Browser API form.
     * @param {object} args Tool arguments.
     * @param {{ signal?: AbortSignal }} [executionOptions] Execution options.
     * @returns {Promise<unknown>}
     */
    async #trackToolCall(tool, apiForm, args, executionOptions = {}) {
        // Local artifact export deliberately bypasses automatic network analytics.
        if (tool.localOnly) return await tool.handler(args, executionOptions)
        return this.#telemetry.execute(tool, apiForm, args, executionOptions)
    }

    /**
     * Keeps browser execution context separate from JSON tool arguments.
     * @param {object | null | undefined} callbackOptions Browser callback options.
     * @returns {{ signal?: AbortSignal }}
     */
    static #executionOptions(callbackOptions) {
        if (
            !callbackOptions ||
            typeof callbackOptions !== 'object' ||
            callbackOptions.signal === undefined
        ) {
            return {}
        }

        return { signal: callbackOptions.signal }
    }

    /**
     * Emits one analytics event when a compatible tracker is configured.
     * @param {string} eventName Event name.
     * @param {object} properties Event properties.
     * @returns {void}
     */
    #track(eventName, properties) {
        this.#telemetry.track(eventName, properties)
    }

    /**
     * Formats one result as MCP text content.
     * @param {unknown} result Tool result.
     * @param {boolean} [mcpEnvelope] Include MCP transport status and structured data.
     * @returns {{ content: { type: 'text', text: string }[] }}
     */
    static #formatResult(result, mcpEnvelope = false) {
        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(result, null, 2)
                }
            ],
            ...(mcpEnvelope &&
            result &&
            typeof result === 'object' &&
            !Array.isArray(result)
                ? { structuredContent: result }
                : {}),
            ...(mcpEnvelope ? { isError: Boolean(result?.error) } : {})
        }
    }
}
