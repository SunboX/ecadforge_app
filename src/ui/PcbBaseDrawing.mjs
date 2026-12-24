import { PcbDrawnPartIndex } from './PcbDrawnPartIndex.mjs'

/**
 * The drawing of one board side without anything that follows the state of the
 * view. Drawings of large boards reach tens of megabytes, so facts about their
 * markup are read once.
 */
export class PcbBaseDrawing {
    /** @type {string} */
    #markup

    /** @type {string} */
    #key

    /** @type {{ start: number, end: number } | null} */
    #content

    /** @type {Map<string, boolean>} */
    #knownTexts

    /** @type {PcbDrawnPartIndex | null} */
    #parts

    /**
     * @param {string} markup Markup of the drawing and its panel.
     * @param {string} [key] Tells the drawings of one document apart.
     */
    constructor(markup, key = '') {
        this.#markup = String(markup)
        this.#key = key
        this.#content = null
        this.#knownTexts = new Map()
        this.#parts = null
    }

    /**
     * Returns the markup of the drawing and its panel.
     * @returns {string}
     */
    get markup() {
        return this.#markup
    }

    /**
     * Returns the key that tells the drawings of one document apart.
     * @returns {string}
     */
    get key() {
        return this.#key
    }

    /**
     * Returns where the content of the SVG begins and ends. Without an SVG,
     * both lie at the end of the markup.
     * @returns {{ start: number, end: number }}
     */
    get content() {
        this.#content ??= this.#findContent()
        return this.#content
    }

    /**
     * Returns whether the markup holds a message instead of a drawing.
     * @returns {boolean}
     */
    get isEmpty() {
        return this.content.start === this.#markup.length
    }

    /**
     * Returns the shapes of the drawing by part.
     * @returns {PcbDrawnPartIndex}
     */
    get parts() {
        this.#parts ??= new PcbDrawnPartIndex(this.#markup)
        return this.#parts
    }

    /**
     * Tells whether the markup contains a text.
     * @param {string} text Searched text.
     * @returns {boolean}
     */
    includes(text) {
        if (!this.#knownTexts.has(text)) {
            this.#knownTexts.set(text, this.#markup.includes(text))
        }
        return this.#knownTexts.get(text)
    }

    /**
     * Finds the content between the tags of the SVG.
     * @returns {{ start: number, end: number }}
     */
    #findContent() {
        const tag = /<svg\b[^>]*>/.exec(this.#markup)
        const start = tag ? tag.index + tag[0].length : -1
        const end = tag ? this.#markup.indexOf('</svg>', start) : -1

        return end < 0
            ? { start: this.#markup.length, end: this.#markup.length }
            : { start, end }
    }
}
