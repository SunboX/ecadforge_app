import { PcbNetSpotlight } from './PcbNetSpotlight.mjs'
import { RenderedFocusKeeper } from './RenderedFocusKeeper.mjs'
import { SvgPaintCover } from './SvgPaintCover.mjs'

/** @typedef {import('./PcbViewMarkup.mjs').PcbViewMarkup} PcbViewMarkup */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

/** Styles that follow the state. They lie in front of the drawing. */
const STATE_STYLES = new Set([
    'pcb-diagnostic-related-preview',
    'pcb-trace-length-visibility-style',
    'pcb-net-highlight-style',
    'pcb-component-highlight-style',
    'pcb-object-opacity-style',
    'pcb-internal-layer-emphasis-style',
    'pcb-layer-visibility-style'
])

/** Marks that follow the state. They lie behind the drawing, on top of it. */
const STATE_MARKS = new Set([
    'pcb-component-selection-marker',
    'pcb-measurement-snap-targets',
    'pcb-measurement-overlay'
])

/** Live preview of an opacity slider, which ends with the next state. */
const PREVIEW_STYLE = 'pcb-object-opacity-preview-style'

/**
 * Keeps the board view in the page. A large drawing takes a second or more to be
 * read and laid out by the browser. So another state of the same drawing
 * only replaces the styles, marks, and controls that differ.
 */
export class PcbViewMount {
    /** @type {any} */
    #contentNode

    /** @type {PcbViewMarkup | null} */
    #view = null

    /** @type {any} */
    #svgNode = null

    /** @type {string} */
    #viewBox = ''

    /**
     * @param {any} contentNode Mount node of the view.
     */
    constructor(contentNode) {
        this.#contentNode = contentNode
    }

    /**
     * Finds the first mark that lies on top of a mounted drawing.
     * @param {any} svgNode Mounted drawing.
     * @returns {any} Mark, or null without any.
     */
    static firstMark(svgNode) {
        let mark = null
        let node = svgNode.lastElementChild
        while (PcbViewMount.#isOnTop(node)) {
            mark = node
            node = node.previousElementSibling
        }
        return mark
    }

    /**
     * Returns the markup of the drawing as the page shows it, for example with
     * the lit shapes of a net. What only helps the browser to paint and to move
     * the drawing is left out.
     * @returns {string}
     */
    get svgMarkup() {
        const shown = this.#svgNode?.innerHTML
        if (typeof shown !== 'string') return this.#view?.toString() || ''

        const { markup, content } = this.#view.drawing
        return (
            markup.slice(
                markup.lastIndexOf('<svg', content.start),
                content.start
            ) +
            PcbNetSpotlight.removeGlowFrom(SvgPaintCover.removeFrom(shown)) +
            '</svg>'
        )
    }

    /**
     * Shows a view as if it was built anew. A drawing that the page shows
     * already stays there and only gets back its first view box.
     * @param {PcbViewMarkup} view Rendered view.
     * @returns {void}
     */
    replace(view) {
        if (this.update(view)) {
            if (this.#svgNode.getAttribute('viewBox') !== this.#viewBox) {
                this.#svgNode.setAttribute('viewBox', this.#viewBox)
            }
            return
        }

        RenderedFocusKeeper.keep(this.#contentNode, () => {
            this.#keepToolbarActivity(() => {
                this.#contentNode.innerHTML = view.toString()
            })
        })
        this.#svgNode = this.#findSvgNode()
        this.#viewBox = this.#svgNode?.getAttribute?.('viewBox') || ''
        this.#view = view
        SvgPaintCover.addTo(this.#svgNode)
    }

    /**
     * The progress indicator belongs to the running download and is mounted
     * separately from the rendered controls. Move it when those are replaced.
     * @param {(toolbar: any) => void} replace Replace the toolbar or the whole board.
     */
    #keepToolbarActivity(replace) {
        const toolbar = this.#contentNode.querySelector?.('.pcb-view__toolbar')
        const activity = toolbar?.querySelector?.('.load-activity')
        replace(toolbar)
        if (activity) {
            this.#contentNode
                .querySelector('.pcb-view__toolbar')
                ?.append(activity)
        }
    }

    /**
     * Brings the mounted view to another state of the same drawing.
     * @param {PcbViewMarkup} view Rendered view.
     * @returns {boolean} False when the view has to be built anew.
     */
    update(view) {
        if (!this.#canUpdate(view)) return false

        const root = this.#svgNode.closest('.pcb-view')
        for (const [name, value] of Object.entries(view.attributes)) {
            if (root.getAttribute(name) !== value)
                root.setAttribute(name, value)
        }
        this.#updateStyles(view.styles)
        this.#updateMarks(view.marks)
        RenderedFocusKeeper.keep(this.#contentNode, () => {
            if (view.toolbar !== this.#view.toolbar) {
                this.#keepToolbarActivity((toolbar) => {
                    toolbar.outerHTML = view.toolbar
                })
            }
            if (view.tools !== this.#view.tools) this.#updateTools(view.tools)
        })
        this.#view = view
        return true
    }

    /**
     * Tells whether the page still shows the drawing of a view.
     * @param {PcbViewMarkup} view Rendered view.
     * @returns {boolean}
     */
    #canUpdate(view) {
        return (
            this.#view?.drawing === view.drawing &&
            typeof this.#svgNode?.insertAdjacentHTML === 'function' &&
            this.#findSvgNode() === this.#svgNode
        )
    }

    /**
     * Finds the mounted drawing.
     * @returns {any}
     */
    #findSvgNode() {
        return this.#contentNode.querySelector?.('.pcb-svg') || null
    }

    /**
     * Updates the styles in front of the drawing. Each one that changes makes
     * the browser look for the elements it applies to, so equal ones stay.
     * @param {{ name: string, rules: string, attributes?: { [name: string]: string } }[]} styles Styles in the order in which they apply.
     * @returns {void}
     */
    #updateStyles(styles) {
        const mounted = new Map()
        let node = this.#svgNode.firstElementChild
        while (STATE_STYLES.has(node?.getAttribute('class'))) {
            mounted.set(node.getAttribute('class'), node)
            node = node.nextElementSibling
        }

        let next = node
        for (const style of [...styles].reverse()) {
            const element =
                mounted.get(style.name) ||
                this.#svgNode.ownerDocument.createElementNS(
                    SVG_NAMESPACE,
                    'style'
                )
            for (const [name, value] of Object.entries({
                class: style.name,
                ...style.attributes
            })) {
                if (element.getAttribute(name) !== value) {
                    element.setAttribute(name, value)
                }
            }
            if (element.textContent !== style.rules) {
                element.textContent = style.rules
            }
            if (!mounted.delete(style.name)) {
                this.#svgNode.insertBefore(element, next)
            }
            next = element
        }
        for (const element of mounted.values()) element.remove()
    }

    /**
     * Tells whether an element does not belong to the drawing but lies behind
     * it, on top.
     * @param {any} node Element or null.
     * @returns {boolean}
     */
    static #isOnTop(node) {
        const name = node?.getAttribute('class')
        return name === PREVIEW_STYLE || STATE_MARKS.has(name)
    }

    /**
     * Updates the marks over the drawing.
     * @param {string} marks SVG markup.
     * @returns {void}
     */
    #updateMarks(marks) {
        const isChanged = marks !== this.#view.marks
        let node = this.#svgNode.lastElementChild
        while (PcbViewMount.#isOnTop(node)) {
            const previous = node.previousElementSibling
            const isPreview = node.getAttribute('class') === PREVIEW_STYLE
            if (isPreview || isChanged) node.remove()
            node = previous
        }
        if (isChanged) this.#svgNode.insertAdjacentHTML('beforeend', marks)
    }

    /**
     * Updates the controls behind the drawing.
     * @param {string} tools HTML markup.
     * @returns {void}
     */
    #updateTools(tools) {
        const panel = this.#svgNode.closest('.pcb-view__content > *')
        panel.parentNode.querySelector('.pcb-measurement-tools')?.remove()
        panel.insertAdjacentHTML('afterend', tools)
    }
}
