const TOOLS_GAP = 10
const VIEW_MARGIN = 8

/**
 * Keeps the marks and buttons of the measuring tool at the same size on the
 * screen. Drawings use units of their own, from mils to millimeters, and every
 * zoom changes how large such a unit is.
 */
export class PcbMeasurementLayout {
    /** @type {HTMLElement} */
    #contentNode

    /** @type {ResizeObserver | null} */
    #resizeObserver

    /**
     * @param {HTMLElement} contentNode PCB panel mount node.
     */
    constructor(contentNode) {
        this.#contentNode = contentNode
        this.#resizeObserver = null
    }

    /**
     * Follows the size of a newly rendered drawing.
     * @param {Element} svgNode PCB SVG.
     * @returns {void}
     */
    observe(svgNode) {
        this.dispose()
        this.update()
        const Observer = svgNode?.ownerDocument?.defaultView?.ResizeObserver
        if (typeof Observer !== 'function') return

        this.#resizeObserver = new Observer(() => this.update())
        this.#resizeObserver.observe(svgNode)
    }

    /**
     * Stops following the drawing.
     * @returns {void}
     */
    dispose() {
        this.#resizeObserver?.disconnect()
        this.#resizeObserver = null
    }

    /**
     * Places marks and buttons for the current zoom.
     * @returns {void}
     */
    update() {
        const svgNode = this.#contentNode.querySelector('.pcb-svg')
        const marks =
            svgNode?.querySelectorAll?.('[data-pcb-measure-mark]') ?? []
        // Reading the matrix lays out the page, which costs time at every step
        // of a zoom. The buttons never come without marks.
        if (!marks.length) return

        const matrix = svgNode.getScreenCTM?.()
        // A drawing that is not displayed has no size on the screen.
        if (!matrix?.a) return

        for (const mark of marks) {
            mark.setAttribute(
                'transform',
                'translate(' +
                    mark.getAttribute('data-pcb-measure-mark') +
                    ') scale(' +
                    1 / matrix.a +
                    ')'
            )
        }
        this.#placeTools(svgNode, matrix)
    }

    /**
     * Places the buttons below the measured area, or where they are still
     * visible when the lower edge of the area is not.
     * @param {SVGSVGElement} svgNode PCB SVG.
     * @param {{ a: number, d: number, e: number, f: number }} matrix Way from the drawing to the window.
     * @returns {void}
     */
    #placeTools(svgNode, matrix) {
        const tools = this.#contentNode.querySelector(
            '[data-pcb-measure-tools]'
        )
        const host = tools?.offsetParent
        if (!host) return

        const [x, y, width, height] = tools
            .getAttribute('data-pcb-measure-tools')
            .split(' ')
            .map(Number)
        const hostBox = host.getBoundingClientRect()
        const view = PcbMeasurementLayout.#visibleBox(
            svgNode.getBoundingClientRect(),
            hostBox
        )
        const left =
            (x + width / 2) * matrix.a + matrix.e - tools.offsetWidth / 2
        const top = (y + height) * matrix.d + matrix.f + TOOLS_GAP

        tools.style.left =
            PcbMeasurementLayout.#clamp(
                left,
                view.left,
                view.right - tools.offsetWidth
            ) -
            hostBox.left +
            'px'
        tools.style.top =
            PcbMeasurementLayout.#clamp(
                top,
                view.top,
                view.bottom - tools.offsetHeight
            ) -
            hostBox.top +
            'px'
    }

    /**
     * Resolves the part of the drawing that its panel shows.
     * @param {DOMRect} drawing Box of the drawing in the window.
     * @param {DOMRect} host Box of the panel in the window.
     * @returns {{ left: number, top: number, right: number, bottom: number }}
     */
    static #visibleBox(drawing, host) {
        return {
            left: Math.max(drawing.left, host.left) + VIEW_MARGIN,
            top: Math.max(drawing.top, host.top) + VIEW_MARGIN,
            right: Math.min(drawing.right, host.right) - VIEW_MARGIN,
            bottom: Math.min(drawing.bottom, host.bottom) - VIEW_MARGIN
        }
    }

    /**
     * Limits a value. The lower limit wins when there is no room.
     * @param {number} value Value.
     * @param {number} low Lower limit.
     * @param {number} high Upper limit.
     * @returns {number}
     */
    static #clamp(value, low, high) {
        return Math.max(Math.min(value, high), low)
    }
}
