import { WebMcpRegistrations } from './WebMcpRegistrations.mjs'

const runtimeSpecifier = '@mcp-b/global/iife'
// Members of submit events in browsers that turn forms into tools themselves.
const FORM_TOOL_MEMBERS = ['agentInvoked', 'respondWith']

/**
 * Imports the package runtime through a literal specifier so deploy rewriting
 * can add the current app version to the emitted asset URL.
 * @returns {Promise<unknown>}
 */
const importRuntime = () => import('@mcp-b/global/iife')

/**
 * Preserves native WebMCP or loads the fallback before registering app tools.
 */
export class WebMcpRuntimeLoader {
    /**
     * Uses a working document context directly; otherwise imports the fallback.
     * @param {object} [environment=globalThis] Browser-like environment.
     * @param {{ importer?: (specifier: string) => Promise<unknown>, specifier?: string }} [options] Loader options.
     * @returns {Promise<{ available: boolean, imported: boolean }>}
     */
    static async initialize(environment = globalThis, options = {}) {
        const browser = WebMcpRuntimeLoader.#resolveBrowser(environment)
        if (!browser || WebMcpRuntimeLoader.#deniesTools(browser.document)) {
            return { available: false, imported: false }
        }

        // The bundled bridge replaces native contexts and can lag behind Chrome's
        // descriptor and execution contracts. Native browsers own those contracts.
        const context = browser.document.modelContext
        if (typeof context?.registerTool === 'function') {
            return {
                available: true,
                imported: WebMcpRegistrations.forContext(context).bridge
            }
        }

        WebMcpRuntimeLoader.configureOptions(browser.window)

        const load = options.importer
            ? () => options.importer(options.specifier || runtimeSpecifier)
            : importRuntime
        try {
            await WebMcpRuntimeLoader.#loadWithoutFormTools(
                browser.window,
                load
            )
        } catch (error) {
            WebMcpRuntimeLoader.#warnImportFailure(browser.window, error)
            return { available: false, imported: false }
        }

        const bridge = browser.document.modelContext
        const available = typeof bridge?.registerTool === 'function'
        if (available) WebMcpRegistrations.forContext(bridge).markBridge()
        return { available, imported: true }
    }

    /**
     * Only a recognized registration policy can veto startup. Some browsers
     * return false for every unknown feature, even where registration works.
     * @param {object} documentRef Browser document.
     * @returns {boolean} Whether the document explicitly denies registration.
     */
    static #deniesTools(documentRef) {
        try {
            const policy =
                documentRef.permissionsPolicy ?? documentRef.featurePolicy
            return (
                policy?.features?.()?.includes('tools') === true &&
                policy.allowsFeature?.('tools') === false
            )
        } catch {
            // Policy introspection is optional. The runtime can still deny access.
            return false
        }
    }

    /**
     * Writes package options before the runtime bundle auto-initializes.
     * @param {object} windowRef Browser window.
     * @returns {object}
     */
    static configureOptions(windowRef) {
        const origin = WebMcpRuntimeLoader.#resolveOrigin(windowRef)
        const existingOptions =
            WebMcpRuntimeLoader.#readExistingOptions(windowRef)
        const nextOptions = WebMcpRuntimeLoader.#buildRuntimeOptions(
            origin,
            existingOptions
        )

        windowRef.__webModelContextOptions = nextOptions
        return nextOptions
    }

    /**
     * Loads the runtime without its search for forms that describe tools. The
     * app describes its tools in code and has no such forms, but the search
     * passes every element of the page after every single change in it. With a
     * large drawing open that takes far longer than the changes themselves.
     * The runtime leaves it out where submit events already know about agents,
     * so they claim to while the runtime starts.
     * @param {object} windowRef Browser window.
     * @param {() => Promise<unknown>} load Import of the runtime.
     * @returns {Promise<void>}
     */
    static async #loadWithoutFormTools(windowRef, load) {
        const events = windowRef.SubmitEvent?.prototype
        const claimed = events
            ? FORM_TOOL_MEMBERS.filter((name) => !(name in events))
            : []
        for (const name of claimed) {
            Object.defineProperty(events, name, {
                configurable: true,
                value: undefined
            })
        }
        try {
            await load()
        } finally {
            for (const name of claimed) delete events[name]
        }
    }

    /**
     * Returns the browser window and document from an injected environment.
     * @param {object} environment Browser-like environment.
     * @returns {{ window: object, document: object } | null}
     */
    static #resolveBrowser(environment) {
        const windowRef = environment?.window || environment || null
        const documentRef = environment?.document || windowRef?.document || null

        if (!windowRef || !documentRef) {
            return null
        }

        return {
            window: windowRef,
            document: documentRef
        }
    }

    /**
     * Reads pre-existing package options when another script already set them.
     * @param {object} windowRef Browser window.
     * @returns {object}
     */
    static #readExistingOptions(windowRef) {
        const options = windowRef.__webModelContextOptions
        if (!options || typeof options !== 'object' || Array.isArray(options)) {
            return {}
        }

        return options
    }

    /**
     * Builds safe package options for the current page origin.
     * @param {string} origin Page origin.
     * @param {object} existingOptions Existing package options.
     * @returns {object}
     */
    static #buildRuntimeOptions(origin, existingOptions) {
        const transport =
            existingOptions.transport &&
            typeof existingOptions.transport === 'object'
                ? existingOptions.transport
                : {}

        return {
            ...existingOptions,
            autoInitialize: true,
            transport: {
                ...transport,
                tabServer: WebMcpRuntimeLoader.#sameOriginTransportOptions(
                    origin,
                    transport.tabServer
                ),
                iframeServer: WebMcpRuntimeLoader.#sameOriginTransportOptions(
                    origin,
                    transport.iframeServer
                )
            }
        }
    }

    /**
     * Combines existing transport options with a same-origin allowlist.
     * @param {string} origin Page origin.
     * @param {object | boolean | undefined} existingTransport Existing options.
     * @returns {object}
     */
    static #sameOriginTransportOptions(origin, existingTransport) {
        const transport =
            existingTransport &&
            typeof existingTransport === 'object' &&
            !Array.isArray(existingTransport)
                ? existingTransport
                : {}

        return {
            ...transport,
            allowedOrigins: [origin]
        }
    }

    /**
     * Resolves the current page origin without falling back to a wildcard.
     * @param {object} windowRef Browser window.
     * @returns {string}
     */
    static #resolveOrigin(windowRef) {
        const location = windowRef.location || {}
        const origin = String(location.origin || '').trim()
        if (origin && origin !== 'null') {
            return origin
        }

        const href = String(location.href || '').trim()
        if (href) {
            try {
                return new URL(href).origin
            } catch (_error) {
                return 'null'
            }
        }

        return 'null'
    }

    /**
     * Logs a non-fatal import failure when a console is available.
     * @param {object} windowRef Browser window.
     * @param {unknown} error Import failure.
     * @returns {void}
     */
    static #warnImportFailure(windowRef, error) {
        if (typeof windowRef.console?.warn === 'function') {
            windowRef.console.warn(
                '[WebMCP] Runtime package could not be loaded.',
                error
            )
        }
    }
}
