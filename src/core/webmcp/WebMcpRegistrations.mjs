// Versioned entry points can evaluate separate copies of the same provider.
// The browser still has only one catalog per model context.
const contextsKey = Symbol.for('ecadforge.webmcp.contexts.v1')

/** Keeps the app's own object-form registrations separate from other providers. */
export class WebMcpRegistrations {
    /** @type {object} Browser model context owning the tool handles. */
    #context

    /** @type {Map<string, { execute: Function, ready: Promise<void> }>} */
    #tools = new Map()

    /** @type {boolean} Whether callbacks must serve the MCP-B transport. */
    #bridge = false

    /** @param {object} context Browser model context. */
    constructor(context) {
        this.#context = context
    }

    /**
     * Shares ownership across app entry points without modifying the browser
     * model context or retaining a previous document's tools.
     * @param {object} context Browser model context.
     * @param {WeakMap<object, WebMcpRegistrations>} [contexts] Private catalog for an injected provider.
     * @returns {WebMcpRegistrations} Catalog owned by this app.
     */
    static forContext(context, contexts = this.#appContexts()) {
        if (!contexts.has(context)) {
            contexts.set(context, new WebMcpRegistrations(context))
        }
        return contexts.get(context)
    }

    /** Returns the page's non-enumerable table of app-owned catalogs. */
    static #appContexts() {
        if (!Object.hasOwn(globalThis, contextsKey)) {
            Object.defineProperty(globalThis, contextsKey, {
                value: new WeakMap()
            })
        }
        return globalThis[contextsKey]
    }

    /** Whether the runtime loader installed this context as the fallback. */
    get bridge() {
        return this.#bridge
    }

    /** Remember the transport when another entry point finds it already installed. */
    markBridge() {
        this.#bridge = true
    }

    /**
     * A new app session supplies the live handler without replacing the browser's
     * tool handle. Only registrations made here are eligible for reuse.
     * @param {object} descriptor Object-form tool.
     * @returns {Promise<void>}
     */
    async publish(descriptor) {
        const { name, execute } = descriptor
        const existing = this.#tools.get(name)
        if (existing) {
            existing.execute = execute
            return existing.ready
        }

        const binding = { execute }
        // Reserve the name before entering even a synchronous registerTool.
        binding.ready = Promise.resolve().then(() =>
            this.#context.registerTool({
                ...descriptor,
                execute: (...args) => binding.execute(...args)
            })
        )
        this.#tools.set(name, binding)
        try {
            await binding.ready
        } catch (error) {
            // A rejected name must remain eligible for a later explicit retry.
            this.#tools.delete(name)
            throw error
        }
    }
}
