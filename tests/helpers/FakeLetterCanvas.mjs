const PIXEL_SIZE = /([\d.]+)px/u

/**
 * Stands in for the canvas of a browser. The letters of its only font are
 * boxes, so a test can ask which places of a picture are painted.
 */
export class FakeLetterCanvas {
    /** @type {number} Pixels. */
    width = 0

    /** @type {number} Pixels. */
    height = 0

    /** @type {Record<string, { advance: number, box: number[] }>} */
    #letters

    /** @type {number[][]} Left, upper, right, and lower edge of all cut letters in pixels. */
    #cut = []

    /** @type {object} */
    #context

    /**
     * @param {Record<string, { advance: number, box: number[] }>} letters Width and left, lower, right, and upper edge of the letters in thousandths of the font size.
     */
    constructor(letters) {
        this.#letters = letters
        this.#context = this.#createContext()
    }

    /**
     * Gives the page such canvases until a test ends.
     * @param {import('node:test').TestContext} t Test.
     * @param {Record<string, { advance: number, box: number[] }>} letters Letters.
     * @returns {void}
     */
    static install(t, letters) {
        const { document } = globalThis
        globalThis.document = {
            createElement: () => new FakeLetterCanvas(letters)
        }
        t.after(() => {
            globalThis.document = document
        })
    }

    /**
     * Places the letters of a line.
     * @param {Record<string, { advance: number, box: number[] }>} letters Letters.
     * @param {string} text Line.
     * @param {number} size Font size.
     * @returns {number[][]} Left, upper, right, and lower edge, from the start of the line on the baseline, to the right and down.
     */
    static boxes(letters, text, size) {
        let start = 0

        return [...text].map((letter) => {
            const { advance, box } = letters[letter]
            const [left, low, right, high] = box
            const edges = [start + left, -high, start + right, -low]
            start += advance
            return edges.map((edge) => (edge * size) / 1000)
        })
    }

    /**
     * @returns {object} Drawing context.
     */
    getContext() {
        return this.#context
    }

    /**
     * Tells whether a place of the picture is painted. The filled area is the
     * whole picture, and its letters are cut out.
     * @param {number} x Pixels from the left.
     * @param {number} y Pixels from the top.
     * @returns {boolean}
     */
    isPainted(x, y) {
        return !this.#cut.some(
            ([left, top, right, bottom]) =>
                x > left && x < right && y > top && y < bottom
        )
    }

    /**
     * Creates the drawing context.
     * @returns {object}
     */
    #createContext() {
        const kept = []
        let place = [1, 1, 0, 0]
        const fontSize = () => Number(PIXEL_SIZE.exec(context.font)[1])
        const lineBoxes = (text) =>
            FakeLetterCanvas.boxes(this.#letters, text, fontSize())
        const context = {
            font: '',
            measureText: (text) => {
                const boxes = lineBoxes(text)
                const advance = [...text].reduce(
                    (sum, letter) => sum + this.#letters[letter].advance,
                    0
                )
                return {
                    width: (advance * fontSize()) / 1000,
                    actualBoundingBoxLeft: -boxes[0][0],
                    actualBoundingBoxRight: boxes.at(-1)[2]
                }
            },
            save: () => kept.push(place),
            restore: () => {
                place = kept.pop()
            },
            setTransform: (scaleX, _b, _c, scaleY, x, y) => {
                place = [scaleX, scaleY, x, y]
            },
            translate: (x, y) => {
                const [scaleX, scaleY, left, top] = place
                place = [scaleX, scaleY, left + x * scaleX, top + y * scaleY]
            },
            scale: (x, y) => {
                const [scaleX, scaleY, left, top] = place
                place = [scaleX * x, scaleY * y, left, top]
            },
            fillRect: () => {},
            fillText: (text, x, y) => {
                const [scaleX, scaleY, left, top] = place
                this.#cut.push(
                    ...lineBoxes(text).map((edges) =>
                        edges.map((edge, index) =>
                            index % 2
                                ? top + (y + edge) * scaleY
                                : left + (x + edge) * scaleX
                        )
                    )
                )
            }
        }

        return context
    }
}
