const FORM_CONTROLS = 'input, select, textarea'

/**
 * Brings mounted markup to a new state in place. A long list usually differs in
 * one or two rows. Only these are touched, so the browser does not lay out
 * thousands of new elements, and scroll positions and the focus stay.
 */
export class MarkupUpdater {
    /**
     * Updates the content of a node.
     * @param {any} mount Node that holds the markup.
     * @param {string} markup New markup with one element at its top. The attributes of this element tell what is shown.
     * @param {{ wholeElements?: string }} [options] Selector of elements that are kept or replaced as a whole, because other code fills them.
     * @returns {boolean} False when nothing was changed, because the markup shows something else or the page cannot parse it.
     */
    static update(mount, markup, options = {}) {
        const template = mount?.ownerDocument?.createElement?.('template')
        if (!template?.content) return false

        template.innerHTML = markup
        const root = template.content.firstElementChild
        const mountedRoot = mount.firstElementChild
        if (
            !root ||
            !mountedRoot ||
            template.content.childNodes.length !== 1 ||
            mount.childNodes.length !== 1 ||
            !mountedRoot.cloneNode(false).isEqualNode(root.cloneNode(false))
        ) {
            return false
        }

        MarkupUpdater.#discardInput(mountedRoot)
        MarkupUpdater.#updateChildren(
            mountedRoot,
            root,
            [FORM_CONTROLS, options.wholeElements].filter(Boolean).join(', ')
        )
        return true
    }

    /**
     * Removes the controls that no longer show the state of their markup, such
     * as a switch that was clicked. New ones take their places.
     * @param {any} root Mounted element.
     * @returns {void}
     */
    static #discardInput(root) {
        for (const control of root.querySelectorAll(FORM_CONTROLS)) {
            const isChanged = control.options
                ? [...control.options].some(
                      (option) => option.selected !== option.defaultSelected
                  )
                : control.value !== control.defaultValue ||
                  control.checked !== control.defaultChecked
            if (isChanged) {
                control.replaceWith(control.ownerDocument.createTextNode(''))
            }
        }
    }

    /**
     * Updates the children of an element one after the other.
     * @param {any} mounted Mounted element.
     * @param {any} next Element with the new content.
     * @param {string} wholeElements Selector of elements that are replaced as a whole.
     * @returns {void}
     */
    static #updateChildren(mounted, next, wholeElements) {
        let node = mounted.firstChild
        let nextNode = next.firstChild
        while (nextNode) {
            const followingNode = nextNode.nextSibling
            const following = node?.nextSibling || null
            if (!node) {
                mounted.append(nextNode)
            } else if (!node.isEqualNode(nextNode)) {
                MarkupUpdater.#updateNode(node, nextNode, wholeElements)
            }
            node = following
            nextNode = followingNode
        }
        while (node) {
            const following = node.nextSibling
            node.remove()
            node = following
        }
    }

    /**
     * Updates one node that differs.
     * @param {any} node Mounted node.
     * @param {any} next New node.
     * @param {string} wholeElements Selector of elements that are replaced as a whole.
     * @returns {void}
     */
    static #updateNode(node, next, wholeElements) {
        const isUpdatable =
            node.localName &&
            node.localName === next.localName &&
            node.namespaceURI === next.namespaceURI &&
            !node.matches(wholeElements)
        if (!isUpdatable) {
            node.replaceWith(next)
            return
        }

        for (const { name } of [...node.attributes]) {
            if (!next.hasAttribute(name)) node.removeAttribute(name)
        }
        for (const { name, value } of next.attributes) {
            if (node.getAttribute(name) !== value)
                node.setAttribute(name, value)
        }
        MarkupUpdater.#updateChildren(node, next, wholeElements)
    }
}
