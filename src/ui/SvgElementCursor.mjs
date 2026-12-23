/**
 * Sets the look of the pointer for the element of a drawing that lies below it.
 *
 * All elements inherit the cursor of their drawing. A change there makes the
 * browser resolve the styles of every element again, which takes a tenth of a
 * second for large boards. So the groups of a drawing keep a cursor of their own
 * in `20-viewer.css`, and another one is set where the pointer is.
 */
export class SvgElementCursor {
    /** @type {any} */
    #element = null

    /**
     * Sets the cursor of the element below the pointer and gives the element
     * before it back its own.
     * @param {any} target Element below the pointer.
     * @param {string} cursor CSS cursor, or an empty text for the usual one.
     * @returns {void}
     */
    show(target, cursor) {
        if (this.#element !== target) this.clear()
        // The drawing itself is styled by its owner.
        if (!cursor || !target?.style || !target.ownerSVGElement) return

        this.#element = target
        if (target.style.cursor !== cursor) target.style.cursor = cursor
    }

    /**
     * Gives the last element back its own cursor.
     * @returns {void}
     */
    clear() {
        const element = this.#element
        this.#element = null
        if (!element) return

        element.style.cursor = ''
        // Exported drawings are copies of the page.
        if (!element.getAttribute?.('style')) element.removeAttribute?.('style')
    }
}
