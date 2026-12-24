/** @typedef {import('./SchematicViewMarkup.mjs').SchematicMark} SchematicMark */
/** @typedef {import('./SchematicViewMarkup.mjs').SchematicViewMarkup} SchematicViewMarkup */

/**
 * Keeps a sheet in the page. The browser has to read and lay out a new drawing
 * and to decode its pictures again, so another selection only replaces the
 * marks.
 */
export class SchematicViewMount {
    /** @type {any} */
    #contentNode

    /** @type {SchematicViewMarkup | null} */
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
     * Shows a view as if it was built anew. A bare drawing that the page shows
     * already stays there and gets what is missing.
     * @param {SchematicViewMarkup} view Rendered view.
     * @returns {void}
     */
    replace(view) {
        if (this.#complete(view)) return

        this.#contentNode.innerHTML = view.toString()
        this.#svgNode = this.#findSvgNode()
        this.#viewBox = this.#svgNode?.getAttribute?.('viewBox') || ''
        this.#view = view
    }

    /**
     * Brings the mounted view to another selection on the same drawing.
     * @param {SchematicViewMarkup} view Rendered view.
     * @returns {boolean} False when the view has to be built anew.
     */
    update(view) {
        if (!this.#canUpdate(view)) return false

        const isUpdated =
            this.#updateMarks(
                'schematic-symbol-highlight',
                'schematic-symbol-hit-targets',
                this.#view.symbolMarks,
                view.symbolMarks
            ) &&
            this.#updateMarks(
                'schematic-net-highlight',
                'schematic-net-hit-targets',
                this.#view.netMarks,
                view.netMarks
            )
        this.#view = isUpdated ? view : null
        return isUpdated
    }

    /**
     * Adds everything that can be selected to the bare drawing in the page. A
     * sheet that was drawn before its document was complete is such a drawing.
     * @param {SchematicViewMarkup} view Rendered view.
     * @returns {boolean} False when the page shows something else.
     */
    #complete(view) {
        const { drawing } = view
        const shown = this.#view?.drawing
        if (
            !shown ||
            shown.markup !== drawing.markup ||
            shown.targets ||
            !this.#isMounted()
        ) {
            return false
        }

        const svgNode = this.#svgNode
        const area =
            svgNode.querySelector('.schematic-scene') ||
            svgNode.querySelector('.schematic-content') ||
            svgNode
        area.insertAdjacentHTML('beforeend', drawing.targets)
        svgNode.insertAdjacentHTML('afterbegin', drawing.styles)
        if (svgNode.getAttribute('viewBox') !== this.#viewBox) {
            svgNode.setAttribute('viewBox', this.#viewBox)
        }
        this.#view = drawing.select()
        return this.update(view)
    }

    /**
     * Tells whether the page still shows the drawing of a view.
     * @param {SchematicViewMarkup} view Rendered view.
     * @returns {boolean}
     */
    #canUpdate(view) {
        return this.#view?.drawing === view.drawing && this.#isMounted()
    }

    /**
     * Tells whether the drawing is still in the page.
     * @returns {boolean}
     */
    #isMounted() {
        return (
            typeof this.#svgNode?.insertAdjacentHTML === 'function' &&
            this.#findSvgNode() === this.#svgNode
        )
    }

    /**
     * Finds the mounted drawing.
     * @returns {any}
     */
    #findSvgNode() {
        return this.#contentNode.querySelector?.('.schematic-svg') || null
    }

    /**
     * Replaces the marks of the selected symbol or net.
     * @param {string} markClass Class of the marks.
     * @param {string} targetClass Class of the group with the click targets. Marks without a rectangle lie right below it.
     * @param {SchematicMark[]} previous Mounted marks.
     * @param {SchematicMark[]} next Wanted marks.
     * @returns {boolean} False when a mark has no place in the page.
     */
    #updateMarks(markClass, targetClass, previous, next) {
        if (
            SchematicViewMount.#text(previous) ===
            SchematicViewMount.#text(next)
        ) {
            return true
        }

        for (const node of [
            ...this.#svgNode.querySelectorAll('.' + markClass)
        ]) {
            node.remove()
        }
        // All places are found before the first mark adds rectangles itself.
        const rects = this.#svgNode.getElementsByTagName('rect')
        const targets = this.#svgNode.querySelector('.' + targetClass)
        const places = next.map(({ place }) =>
            place ? SchematicViewMount.#rectAt(rects, place) : targets
        )
        if (!places.every(Boolean)) return false

        next.forEach(({ markup, place }, index) => {
            places[index].insertAdjacentHTML(
                place ? 'afterend' : 'beforebegin',
                markup
            )
        })
        return true
    }

    /**
     * Returns the rectangle of a mark, unless another one lies there.
     * @param {ArrayLike<any>} rects Rectangles in the page.
     * @param {{ index: number, x: number, y: number }} place Place of the mark.
     * @returns {any}
     */
    static #rectAt(rects, { index, x, y }) {
        const rect = rects[index]
        const isSame =
            rect &&
            Number(rect.getAttribute('x')) === x &&
            Number(rect.getAttribute('y')) === y

        return isSame ? rect : null
    }

    /**
     * Joins marks to a text that tells them apart.
     * @param {SchematicMark[]} marks Marks.
     * @returns {string}
     */
    static #text(marks) {
        return marks.map(({ markup }) => markup).join('')
    }
}
