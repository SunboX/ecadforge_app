import { FakeElement, FakeText } from './FakeElement.mjs'

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml'
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const TOKEN_PATTERN =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|[^<]+/g
const ATTRIBUTE_PATTERN = /([\w:-]+)(?:="([^"]*)")?/g
/** HTML elements without content. */
const EMPTY = new Set(['br', 'hr', 'img', 'input', 'link', 'meta'])

/**
 * A page for tests of the views. It parses markup into elements, so that a test
 * can tell which of them stay when a view changes.
 */
export class FakePage {
    /** Element that has the keyboard focus. */
    activeElement = null
    /** Attribute changes, recorded while this is a list. */
    changes = null
    #listeners = new Map()

    constructor() {
        this.documentElement = new FakeElement(this, 'html')
        this.body = new FakeElement(this, 'body')
        this.documentElement.append(this.body)
        this.defaultView = {
            getComputedStyle: (element) => ({ ...element.computedStyle })
        }
    }

    /**
     * Creates a page that holds one element.
     * @param {string} [markup] Markup of the element.
     * @returns {FakeElement}
     */
    static mount(markup = '<div id="viewContent"></div>') {
        const page = new FakePage()
        page.body.innerHTML = markup
        return page.body.firstElementChild
    }

    /**
     * @param {string} name Element name.
     * @returns {FakeElement}
     */
    createElement(name) {
        return new FakeElement(this, name)
    }

    /**
     * @param {string} namespace Namespace.
     * @param {string} name Element name.
     * @returns {FakeElement}
     */
    createElementNS(namespace, name) {
        return new FakeElement(this, name, namespace)
    }

    /**
     * @param {string} text Text.
     * @returns {FakeText}
     */
    createTextNode(text) {
        return new FakeText(text)
    }

    /**
     * @param {string} selector Selector list.
     * @returns {FakeElement | null}
     */
    querySelector(selector) {
        return this.documentElement.querySelector(selector)
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) this.#listeners.set(type, new Set())
        this.#listeners.get(type).add(listener)
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    removeEventListener(type, listener) {
        this.#listeners.get(type)?.delete(listener)
    }

    /**
     * Counts the listeners of the page itself.
     * @returns {number}
     */
    get listenerCount() {
        return [...this.#listeners.values()].reduce(
            (count, listeners) => count + listeners.size,
            0
        )
    }

    /**
     * Calls the listeners of the page.
     * @param {any} event Event.
     * @returns {void}
     */
    notify(event) {
        for (const listener of [...(this.#listeners.get(event.type) || [])]) {
            listener(event)
        }
    }

    /**
     * Parses markup.
     * @param {string} markup Markup.
     * @param {string} [namespace] Namespace around the markup.
     * @returns {(FakeElement | FakeText)[]}
     */
    parse(markup, namespace = HTML_NAMESPACE) {
        const root = new FakeElement(this, '#fragment', namespace)
        const open = [root]
        for (const [token, slash, name, attributes, end] of String(
            markup
        ).matchAll(TOKEN_PATTERN)) {
            const parent = open.at(-1)
            if (token.startsWith('<!--')) continue
            if (!name) {
                parent.append(new FakeText(FakePage.#unescape(token)))
            } else if (slash) {
                if (parent.localName !== name) {
                    throw new Error(`</${name}> closes <${parent.localName}>.`)
                }
                open.pop()
            } else {
                const element = this.#element(parent, name, attributes)
                parent.append(element)
                const isHtml = element.namespaceURI === HTML_NAMESPACE
                if (isHtml ? !EMPTY.has(name) : !end) open.push(element)
            }
        }
        if (open.length > 1) {
            throw new Error(`<${open.at(-1).localName}> stays open.`)
        }
        const nodes = [...root.childNodes]
        for (const node of nodes) node.remove()
        return nodes
    }

    /**
     * Creates an element from its opening tag.
     * @param {FakeElement} parent Element around it.
     * @param {string} name Element name.
     * @param {string} attributes Attribute text.
     * @returns {FakeElement}
     */
    #element(parent, name, attributes) {
        const element = new FakeElement(
            this,
            name,
            name === 'svg' ? SVG_NAMESPACE : parent.namespaceURI
        )
        for (const [, key, value = ''] of attributes.matchAll(
            ATTRIBUTE_PATTERN
        )) {
            element.setAttribute(key, FakePage.#unescape(value))
        }
        return element
    }

    /**
     * Returns the text of escaped markup.
     * @param {string} text Escaped text.
     * @returns {string}
     */
    static #unescape(text) {
        return text
            .replaceAll('&quot;', '"')
            .replaceAll('&#39;', "'")
            .replaceAll('&gt;', '>')
            .replaceAll('&lt;', '<')
            .replaceAll('&amp;', '&')
    }
}
