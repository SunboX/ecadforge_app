import { FakeSelector } from './FakeSelector.mjs'

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml'

/**
 * Text of a fake page.
 */
export class FakeText {
    parentNode = null

    /**
     * @param {string} data Text.
     */
    constructor(data) {
        this.data = String(data)
    }

    /** @returns {FakeElement | null} Element that holds the text. */
    get parentElement() {
        return this.parentNode
    }

    /** @returns {FakeNode | null} Node behind this one. */
    get nextSibling() {
        return FakeElement.sibling(this, 1)
    }

    /** @returns {string} Text. */
    get textContent() {
        return this.data
    }

    /** @returns {string} Escaped text. */
    get outerHTML() {
        return this.data
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
    }

    /**
     * Compares two nodes.
     * @param {FakeNode} other Other node.
     * @returns {boolean}
     */
    isEqualNode(other) {
        return other instanceof FakeText && other.data === this.data
    }

    /** @returns {void} */
    remove() {
        this.parentNode?.removeChild(this)
    }

    /**
     * Puts another node in this place.
     * @param {FakeNode} node New node.
     * @returns {void}
     */
    replaceWith(node) {
        const parent = this.parentNode
        parent.insertBefore(node, this)
        this.remove()
    }
}

/** @typedef {FakeText | FakeElement} FakeNode */

/**
 * Element of a fake page. It knows as much of the page API as the views use, and
 * counts how often it was created from markup through its identity: a node that
 * stays the same object was not built anew.
 */
export class FakeElement {
    parentNode = null
    childNodes = []
    /** Place in the window. */
    box = { left: 0, top: 0, width: 0, height: 0 }
    /** Styles that the browser would compute. */
    computedStyle = {}
    #attributes = new Map()
    #listeners = new Map()
    #style = null
    #value = null
    #checked = null

    /**
     * @param {any} ownerDocument Page.
     * @param {string} localName Element name.
     * @param {string} [namespaceURI] Namespace.
     */
    constructor(ownerDocument, localName, namespaceURI = HTML_NAMESPACE) {
        this.ownerDocument = ownerDocument
        this.localName = localName
        this.namespaceURI = namespaceURI
        if (localName === 'template') {
            this.content = new FakeElement(ownerDocument, '#fragment')
        }
    }

    /** @returns {string} Element name as pages state it. */
    get tagName() {
        return this.namespaceURI === HTML_NAMESPACE
            ? this.localName.toUpperCase()
            : this.localName
    }

    /** @returns {{ name: string, value: string }[]} Attributes. */
    get attributes() {
        return [...this.#attributes].map(([name, value]) => ({ name, value }))
    }

    /** @returns {FakeElement | null} Parent element. */
    get parentElement() {
        return this.parentNode?.localName === '#fragment'
            ? null
            : this.parentNode
    }

    /** @returns {FakeElement[]} Child elements. */
    get children() {
        return this.childNodes.filter((node) => node instanceof FakeElement)
    }

    /** @returns {FakeNode | null} First child. */
    get firstChild() {
        return this.childNodes[0] || null
    }

    /** @returns {FakeElement | null} First child element. */
    get firstElementChild() {
        return this.children[0] || null
    }

    /** @returns {FakeElement | null} Last child element. */
    get lastElementChild() {
        return this.children.at(-1) || null
    }

    /** @returns {FakeNode | null} Node behind this one. */
    get nextSibling() {
        return FakeElement.sibling(this, 1)
    }

    /** @returns {FakeElement | null} Element behind this one. */
    get nextElementSibling() {
        return this.#elementSibling(1)
    }

    /** @returns {FakeElement | null} Element in front of this one. */
    get previousElementSibling() {
        return this.#elementSibling(-1)
    }

    /** @returns {FakeElement | null} SVG that holds the element. */
    get ownerSVGElement() {
        return this.parentElement?.closest('svg') || null
    }

    /** @returns {string} Id. */
    get id() {
        return this.getAttribute('id') || ''
    }

    /** @returns {{ add: Function, remove: Function, toggle: Function, contains: Function }} Classes. */
    get classList() {
        const read = () =>
            (this.getAttribute('class') || '').split(/\s+/).filter(Boolean)
        const write = (names) => this.setAttribute('class', names.join(' '))
        const toggle = (name, isSet = !read().includes(name)) => {
            const others = read().filter((other) => other !== name)
            if (isSet !== read().includes(name)) {
                write(isSet ? [...others, name] : others)
            }
            return isSet
        }
        return {
            add: (...names) => names.forEach((name) => toggle(name, true)),
            remove: (...names) => names.forEach((name) => toggle(name, false)),
            toggle,
            contains: (name) => read().includes(name)
        }
    }

    /** @returns {any} Styles of the element itself, which its attribute mirrors. */
    get style() {
        this.#style ??= new Proxy(
            {},
            {
                get: (_, name) => this.#styles().get(String(name)) || '',
                set: (_, name, value) => {
                    const styles = this.#styles()
                    if (value === '') styles.delete(String(name))
                    else styles.set(String(name), String(value))
                    this.setAttribute(
                        'style',
                        [...styles]
                            .map(([key, text]) => key + ': ' + text)
                            .join('; ')
                    )
                    return true
                }
            }
        )
        return this.#style
    }

    /** @returns {string} Markup of the content. */
    get innerHTML() {
        return (this.content || this).childNodes
            .map((node) => node.outerHTML)
            .join('')
    }

    /** @param {string} markup New content. */
    set innerHTML(markup) {
        const target = this.content || this
        for (const node of [...target.childNodes]) node.remove()
        target.append(...this.#parse(markup))
    }

    /** @returns {string} Markup of the element. */
    get outerHTML() {
        const attributes = this.attributes
            .map(
                ({ name, value }) =>
                    ` ${name}="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`
            )
            .join('')
        return `<${this.localName}${attributes}>${this.innerHTML}</${this.localName}>`
    }

    /** @param {string} markup Markup that takes the place of the element. */
    set outerHTML(markup) {
        this.insertAdjacentHTML('beforebegin', markup)
        this.remove()
    }

    /** @returns {string} Text. */
    get textContent() {
        return this.childNodes.map((node) => node.textContent).join('')
    }

    /** @param {string} text New text. */
    set textContent(text) {
        for (const node of [...this.childNodes]) node.remove()
        if (text !== '') this.append(new FakeText(text))
    }

    /** @returns {string} Value that the attribute states. */
    get defaultValue() {
        return this.localName === 'textarea'
            ? this.textContent
            : (this.getAttribute('value') ?? '')
    }

    /** @returns {string} Current value of a control. */
    get value() {
        return this.#value ?? this.defaultValue
    }

    /** @param {string} value Value that a user entered. */
    set value(value) {
        this.#value = String(value)
    }

    /** @returns {boolean} Whether the attribute checks the control. */
    get defaultChecked() {
        return this.hasAttribute('checked')
    }

    /** @returns {boolean} Current state of a check box. */
    get checked() {
        return this.#checked ?? this.defaultChecked
    }

    /** @param {boolean} isChecked State that a user chose. */
    set checked(isChecked) {
        this.#checked = isChecked
    }

    /** @returns {FakeElement[] | undefined} Options of a list. */
    get options() {
        return this.localName === 'select'
            ? this.querySelectorAll('option')
            : undefined
    }

    /** @returns {boolean} Whether the attribute selects the option. */
    get defaultSelected() {
        return this.hasAttribute('selected')
    }

    /** @returns {boolean} Current state of an option. */
    get selected() {
        return this.#checked ?? this.defaultSelected
    }

    /** @param {boolean} isSelected State that a user chose. */
    set selected(isSelected) {
        this.#checked = isSelected
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) ?? null
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
        this.ownerDocument.changes?.push([this, name, String(value)])
    }

    /**
     * @param {string} name Attribute name.
     * @returns {boolean}
     */
    hasAttribute(name) {
        return this.#attributes.has(name)
    }

    /**
     * @param {string} name Attribute name.
     * @returns {void}
     */
    removeAttribute(name) {
        this.#attributes.delete(name)
        this.ownerDocument.changes?.push([this, name, null])
    }

    /**
     * @param {string} name Attribute name.
     * @param {boolean} [isSet] Whether the element has the attribute afterwards.
     * @returns {boolean}
     */
    toggleAttribute(name, isSet = !this.hasAttribute(name)) {
        if (!isSet) this.removeAttribute(name)
        else if (!this.hasAttribute(name)) this.setAttribute(name, '')
        return isSet
    }

    /**
     * Adds nodes at the end.
     * @param {...FakeNode} nodes Nodes.
     * @returns {void}
     */
    append(...nodes) {
        for (const node of nodes) this.insertBefore(node, null)
    }

    /**
     * Adds a node at the end.
     * @param {FakeNode} node Node.
     * @returns {FakeNode}
     */
    appendChild(node) {
        return this.insertBefore(node, null)
    }

    /**
     * Adds a node in front of another one.
     * @param {FakeNode} node Node.
     * @param {FakeNode | null} next Child behind the new one.
     * @returns {FakeNode}
     */
    insertBefore(node, next) {
        node.parentNode?.removeChild(node)
        const index = next
            ? this.childNodes.indexOf(next)
            : this.childNodes.length
        if (index < 0) throw new Error('The node is not a child.')
        this.childNodes.splice(index, 0, node)
        node.parentNode = this
        return node
    }

    /**
     * Removes a child. The page takes the focus of a removed control.
     * @param {FakeNode} node Child.
     * @returns {void}
     */
    removeChild(node) {
        const index = this.childNodes.indexOf(node)
        if (index < 0) throw new Error('The node is not a child.')
        const page = this.ownerDocument
        if (page.activeElement && node.contains?.(page.activeElement)) {
            page.activeElement = page.body
        }
        this.childNodes.splice(index, 1)
        node.parentNode = null
    }

    /** @returns {void} */
    remove() {
        this.parentNode?.removeChild(this)
    }

    /** @returns {void} */
    focus() {
        this.ownerDocument.activeElement = this
    }

    /** @returns {void} */
    click() {
        this.dispatch('click')
    }

    /**
     * Puts another node in this place.
     * @param {FakeNode} node New node.
     * @returns {void}
     */
    replaceWith(node) {
        const parent = this.parentNode
        parent.insertBefore(node, this)
        this.remove()
    }

    /**
     * Adds parsed markup beside or inside of the element.
     * @param {'beforebegin' | 'afterbegin' | 'beforeend' | 'afterend'} position Place.
     * @param {string} markup Markup.
     * @returns {void}
     */
    insertAdjacentHTML(position, markup) {
        const isInside = ['afterbegin', 'beforeend'].includes(position)
        const target = isInside ? this : this.parentNode
        const next = {
            beforebegin: this,
            afterbegin: this.firstChild,
            beforeend: null,
            afterend: this.nextSibling
        }[position]
        const context = isInside ? this : this.parentElement || this
        for (const node of context.#parse(markup)) {
            target.insertBefore(node, next)
        }
    }

    /**
     * Copies the element.
     * @param {boolean} [isDeep] Whether the content is copied too.
     * @returns {FakeElement}
     */
    cloneNode(isDeep = false) {
        const copy = new FakeElement(
            this.ownerDocument,
            this.localName,
            this.namespaceURI
        )
        copy.#attributes = new Map(this.#attributes)
        if (isDeep) copy.innerHTML = this.innerHTML
        return copy
    }

    /**
     * Compares two nodes with their content.
     * @param {FakeNode} other Other node.
     * @returns {boolean}
     */
    isEqualNode(other) {
        return (
            other instanceof FakeElement &&
            other.localName === this.localName &&
            other.namespaceURI === this.namespaceURI &&
            other.#attributes.size === this.#attributes.size &&
            [...this.#attributes].every(
                ([name, value]) => other.getAttribute(name) === value
            ) &&
            other.childNodes.length === this.childNodes.length &&
            this.childNodes.every((node, index) =>
                node.isEqualNode(other.childNodes[index])
            )
        )
    }

    /**
     * Tells whether a node lies in this one.
     * @param {FakeNode | null} node Node.
     * @returns {boolean}
     */
    contains(node) {
        return Boolean(
            node && (node === this || this.contains(node.parentNode))
        )
    }

    /**
     * @param {string} selector Selector list.
     * @returns {boolean}
     */
    matches(selector) {
        return FakeSelector.matches(this, selector)
    }

    /**
     * @param {string} selector Selector list.
     * @returns {FakeElement | null}
     */
    closest(selector) {
        return this.matches(selector)
            ? this
            : this.parentElement?.closest(selector) || null
    }

    /**
     * @param {string} selector Selector list.
     * @returns {FakeElement[]}
     */
    querySelectorAll(selector) {
        return this.#descendants().filter((element) =>
            FakeSelector.matches(element, selector, this)
        )
    }

    /**
     * @param {string} selector Selector list.
     * @returns {FakeElement | null}
     */
    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null
    }

    /**
     * @param {string} name Element name or `*`.
     * @returns {FakeElement[]}
     */
    getElementsByTagName(name) {
        return this.#descendants().filter(
            (element) => name === '*' || element.localName === name
        )
    }

    /** @returns {{ left: number, top: number, width: number, height: number, right: number, bottom: number }} Place in the window. */
    getBoundingClientRect() {
        const { left, top, width, height } = this.box
        return {
            left,
            top,
            width,
            height,
            right: left + width,
            bottom: top + height
        }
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

    /** @returns {number} Number of listeners on this element. */
    get listenerCount() {
        return [...this.#listeners.values()].reduce(
            (count, listeners) => count + listeners.size,
            0
        )
    }

    /**
     * Sends an event to this element and to all around it.
     * @param {string} type Event type.
     * @param {object} [details] Event fields.
     * @returns {any} Event.
     */
    dispatch(type, details = {}) {
        const event = {
            type,
            target: this,
            isStopped: false,
            preventDefault() {},
            stopPropagation() {
                this.isStopped = true
            },
            ...details
        }
        let node = this
        while (node && !event.isStopped) {
            event.currentTarget = node
            node.notify(event)
            node = node.parentElement || node.ownerDocument || null
        }
        return event
    }

    /**
     * Calls the listeners of this element alone.
     * @param {any} event Event.
     * @returns {void}
     */
    notify(event) {
        for (const listener of [...(this.#listeners.get(event.type) || [])]) {
            listener(event)
        }
    }

    /**
     * Returns the node beside another one.
     * @param {FakeNode} node Node.
     * @param {1 | -1} step Direction.
     * @returns {FakeNode | null}
     */
    static sibling(node, step) {
        const siblings = node.parentNode?.childNodes || []
        return siblings[siblings.indexOf(node) + step] || null
    }

    /**
     * Returns the element beside this one.
     * @param {1 | -1} step Direction.
     * @returns {FakeElement | null}
     */
    #elementSibling(step) {
        const siblings = this.parentNode?.children || []
        return siblings[siblings.indexOf(this) + step] || null
    }

    /**
     * Lists all elements inside of this one in the order of the page.
     * @returns {FakeElement[]}
     */
    #descendants() {
        return this.children.flatMap((child) => [
            child,
            ...child.#descendants()
        ])
    }

    /**
     * Reads the styles of the element itself.
     * @returns {Map<string, string>}
     */
    #styles() {
        return new Map(
            (this.getAttribute('style') || '')
                .split(';')
                .map((rule) => rule.split(/:(.*)/s))
                .filter(([name]) => name.trim())
                .map(([name, value]) => [name.trim(), value.trim()])
        )
    }

    /**
     * Parses markup as content of this element.
     * @param {string} markup Markup.
     * @returns {FakeNode[]}
     */
    #parse(markup) {
        return this.ownerDocument.parse(
            markup,
            this.localName === '#fragment' ? HTML_NAMESPACE : this.namespaceURI
        )
    }
}
