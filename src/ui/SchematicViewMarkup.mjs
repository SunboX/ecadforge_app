/**
 * A mark of a selection and the rectangle that it lies on, if there is one.
 * @typedef {{ markup: string, place: { index: number, end: number, x: number, y: number } | null }} SchematicMark
 */

/**
 * A rendered sheet in parts: the drawing, which stays the same in every state
 * of the view, and the marks of the selected symbol and net.
 */
export class SchematicViewMarkup {
    /** @type {import('./SchematicSheetDrawing.mjs').SchematicSheetDrawing} */
    #drawing

    /** @type {{ symbols: SchematicMark[], nets: SchematicMark[] }} */
    #marks

    /**
     * @param {import('./SchematicSheetDrawing.mjs').SchematicSheetDrawing} drawing Unchanging drawing.
     * @param {{ symbols: SchematicMark[], nets: SchematicMark[] }} marks Marks by kind.
     */
    constructor(drawing, marks) {
        this.#drawing = drawing
        this.#marks = marks
    }

    /**
     * Returns the unchanging drawing. Views of the same drawing share it.
     * @returns {import('./SchematicSheetDrawing.mjs').SchematicSheetDrawing}
     */
    get drawing() {
        return this.#drawing
    }

    /**
     * Returns the marks of the selected symbol.
     * @returns {SchematicMark[]}
     */
    get symbolMarks() {
        return this.#marks.symbols
    }

    /**
     * Returns the marks of the selected net.
     * @returns {SchematicMark[]}
     */
    get netMarks() {
        return this.#marks.nets
    }

    /**
     * Returns the marks of the selected symbol alone, in the order and in the
     * scale of the drawing. That is enough to find them on the sheet.
     * @returns {string}
     */
    get symbolMarkup() {
        const { symbols } = this.#marks
        const placed = symbols
            .filter(({ place }) => place)
            .reverse()
            .sort((left, right) => left.place.end - right.place.end)
        const others = symbols.filter(({ place }) => !place)

        return (
            this.#drawing.sceneTag +
            [...placed, ...others].map(({ markup }) => markup).join('')
        )
    }

    /**
     * Joins the parts to the markup of the whole sheet.
     * @returns {string}
     */
    toString() {
        return this.#drawing.join(this.#marks)
    }
}
