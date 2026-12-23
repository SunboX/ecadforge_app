import vm from 'node:vm'

/** Globals that scripts of a page find in every browser and in Node.js. */
const SHARED_GLOBALS = [
    'AbortController',
    'AbortSignal',
    'DOMException',
    'Event',
    'EventTarget',
    'MessageEvent',
    'TextDecoder',
    'TextEncoder',
    'clearTimeout',
    'crypto',
    'performance',
    'queueMicrotask',
    'setTimeout',
    'structuredClone'
]

/** Runs first in every page: names of the window, and what Node.js 20 lacks. */
const PAGE_START = `
    for (const name of ['window', 'self', 'parent', 'top', 'frames']) {
        globalThis[name] = globalThis
    }
    Promise.withResolvers ??= function () {
        const result = {}
        result.promise = new this((resolve, reject) =>
            Object.assign(result, { resolve, reject })
        )
        return result
    }
`

/** Addresses with the static methods of a browser, which Node.js 20 lacks. */
class PageUrl extends URL {
    /**
     * Reads an address without an error for unusable ones.
     * @param {string} url Address.
     * @param {string} [base] Address it is relative to.
     * @returns {PageUrl | null}
     */
    static parse(url, base) {
        return URL.canParse(url, base) ? new PageUrl(url, base) : null
    }
}

/**
 * Runs packaged browser scripts in a realm of their own with the few parts of
 * a page they need to start. It counts how often a script looks at the page.
 */
export class FakeBrowserRealm {
    /** @type {vm.Context} */
    #context

    /** Observers a script started: what they watch. */
    #observed = []

    /** How often a script asked for all elements of the page. */
    #searches = 0

    /**
     * @param {string} [origin] Origin of the page.
     */
    constructor(origin = 'https://app.test') {
        const realm = this
        /** Node of the page. */
        class Node extends EventTarget {}
        /** Element of the page. */
        class Element extends Node {
            /** Creates the inner tree of an element. */
            attachShadow() {}
        }
        /** Form of the page. */
        class HTMLFormElement extends Element {
            /** Sends the form. */
            submit() {}
        }
        /** The page itself. */
        class Document extends Node {
            /** @returns {object} Window that shows the page. */
            get defaultView() {
                return realm.window
            }

            /** @returns {object[]} Elements of the page, of which it has none. */
            querySelectorAll() {
                realm.#searches += 1
                return []
            }
        }
        /** Notes what a script watches. */
        class MutationObserver {
            /**
             * @param {object} target Watched node.
             * @param {object} options Kinds of changes.
             */
            observe(target, options) {
                realm.#observed.push({ target, options })
            }

            /** Ends the observation. */
            disconnect() {}
        }

        this.#context = vm.createContext({
            ...Object.fromEntries(
                SHARED_GLOBALS.map((name) => [name, globalThis[name]])
            ),
            Document,
            Element,
            HTMLFormElement,
            MutationObserver,
            Node,
            ShadowRoot: class extends Node {},
            SubmitEvent: class extends Event {},
            URL: PageUrl,
            // Scripts warn about the parts of a browser that are missing here.
            console: { error() {}, log() {}, warn() {} },
            document: new Document(),
            isSecureContext: true,
            location: { origin, href: origin + '/', hostname: 'app.test' },
            origin,
            length: 0,
            addEventListener() {},
            removeEventListener() {},
            postMessage() {}
        })
        this.run(PAGE_START)
    }

    /** @returns {any} Window of the page. */
    get window() {
        return vm.runInContext('globalThis', this.#context)
    }

    /** @returns {any} Page. */
    get document() {
        return this.window.document
    }

    /** @returns {{ target: object, options: object }[]} Observations that scripts started. */
    get observed() {
        return this.#observed
    }

    /** @returns {number} How often scripts asked for all elements of the page. */
    get searches() {
        return this.#searches
    }

    /**
     * Runs a script in the page.
     * @param {string} code Script.
     * @returns {unknown}
     */
    run(code) {
        return vm.runInContext(code, this.#context)
    }
}
