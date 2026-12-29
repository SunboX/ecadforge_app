import { SchematicMarkupTools } from './SchematicMarkupTools.mjs'
import { SchematicRectIndex } from './SchematicRectIndex.mjs'
import { SchematicViewMarkup } from './SchematicViewMarkup.mjs'

/**
 * What can be selected on a sheet, either its symbols or its nets.
 * @typedef {object} SchematicOverlay
 * @property {string} style Style element of the targets and marks.
 * @property {string} targets Group of invisible click targets.
 * @property {(key: string) => { markup: string, anchors?: { minX: number, minY: number, maxX: number, maxY: number }[] }[]} marks Returns the marks of a selection. A mark lies right above the first rectangle that fills one of its anchors, otherwise on top of the drawing.
 */

/**
 * The drawing of a sheet together with everything that can be selected on it.
 * It is the same in every state of the view, so it is prepared once.
 */
export class SchematicSheetDrawing {
    /** @type {string} */
    #markup

    /** @type {SchematicOverlay | null} */
    #symbols

    /** @type {SchematicOverlay | null} */
    #nets

    /** @type {number | null} */
    #styleIndex

    /** @type {number | null} */
    #targetIndex

    /** @type {SchematicRectIndex | null} */
    #rects

    /** @type {string | null} */
    #sceneTag

    /**
     * @param {string} markup Rendered sheet.
     * @param {{ symbols?: SchematicOverlay | null, nets?: SchematicOverlay | null }} [overlays] Selectable symbols and nets.
     */
    constructor(markup, { symbols = null, nets = null } = {}) {
        this.#markup = String(markup)
        this.#symbols = symbols
        this.#nets = nets
        const svgTag = /<svg\b[^>]*>/.exec(this.#markup)
        this.#styleIndex = svgTag ? svgTag.index + svgTag[0].length : null
        this.#targetIndex =
            symbols || nets
                ? SchematicSheetDrawing.#findTargetIndex(this.#markup)
                : null
        this.#rects = null
        this.#sceneTag = null
    }

    /**
     * Returns the markup of the drawing alone, without anything that can be
     * selected.
     * @returns {string}
     */
    get markup() {
        return this.#markup
    }

    /**
     * Returns the styles of everything that can be selected.
     * @returns {string}
     */
    get styles() {
        return (this.#nets?.style || '') + (this.#symbols?.style || '')
    }

    /**
     * Returns the click targets in the order in which they lie on the drawing.
     * @returns {string}
     */
    get targets() {
        return (this.#symbols?.targets || '') + (this.#nets?.targets || '')
    }

    /**
     * Returns the opening tag of the group that scales the drawing, or an empty
     * text.
     * @returns {string}
     */
    get sceneTag() {
        this.#sceneTag ??=
            SchematicMarkupTools.findGroup(
                this.#markup,
                'schematic-scene'
            )?.[0] || ''
        return this.#sceneTag
    }

    /**
     * Returns whether there is nothing to see: the markup holds a message, or
     * a sheet with nothing in the group that scales the drawing.
     * @returns {boolean}
     */
    get isEmpty() {
        if (this.#styleIndex === null) return true

        const tag = this.sceneTag
        return (
            Boolean(tag) &&
            this.#markup.startsWith(
                '</g>',
                this.#markup.indexOf(tag) + tag.length
            )
        )
    }

    /**
     * Renders the view for a selection.
     * @param {string} [componentKey] Key of the selected symbol.
     * @param {string} [netName] Name of the selected net.
     * @returns {SchematicViewMarkup}
     */
    select(componentKey = '', netName = '') {
        return new SchematicViewMarkup(this, {
            symbols: this.#marks(this.#symbols, componentKey),
            nets: this.#marks(this.#nets, netName)
        })
    }

    /**
     * Joins the drawing with the marks of a selection.
     * @param {{ symbols: import('./SchematicViewMarkup.mjs').SchematicMark[], nets: import('./SchematicViewMarkup.mjs').SchematicMark[] }} marks Marks by kind.
     * @returns {string}
     */
    join(marks) {
        const parts = []
        for (const { place, markup } of marks.symbols) {
            // Marks above the same rectangle lie on top of each other.
            if (place) parts.unshift([place.end, markup])
        }
        for (const [overlay, overlayMarks] of [
            [this.#symbols, marks.symbols],
            [this.#nets, marks.nets]
        ]) {
            if (!overlay) continue
            for (const { place, markup } of overlayMarks) {
                if (!place) parts.push([this.#targetIndex, markup])
            }
            parts.push([this.#targetIndex, overlay.targets])
            parts.unshift([this.#styleIndex, overlay.style])
        }

        let text = ''
        let written = 0
        for (const [index, part] of parts
            .filter(([index]) => index !== null)
            .sort(([left], [right]) => left - right)) {
            text += this.#markup.slice(written, index) + part
            written = index
        }
        return text + this.#markup.slice(written)
    }

    /**
     * Resolves the marks of one selection and their places.
     * @param {SchematicOverlay | null} overlay Selectable symbols or nets.
     * @param {string} key Key of the selected symbol or net.
     * @returns {import('./SchematicViewMarkup.mjs').SchematicMark[]}
     */
    #marks(overlay, key) {
        const selectedKey = String(key || '').trim()
        if (!overlay || !selectedKey) return []

        return overlay.marks(selectedKey).map(({ markup, anchors = [] }) => ({
            markup,
            place: this.#findPlace(anchors)
        }))
    }

    /**
     * Finds the first rectangle that fills one of several bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }[]} anchors Bounds in the coordinates of the drawing.
     * @returns {{ index: number, end: number, x: number, y: number } | null}
     */
    #findPlace(anchors) {
        if (!anchors.length || this.#styleIndex === null) return null

        this.#rects ??= new SchematicRectIndex(this.#markup, this.#styleIndex)
        for (const anchor of anchors) {
            const place = this.#rects.find(anchor)
            if (place) return place
        }
        return null
    }

    /**
     * Finds the place of the click targets: the end of the group that holds
     * the drawing, otherwise the end of the SVG.
     * @param {string} markup SVG markup.
     * @returns {number | null}
     */
    static #findTargetIndex(markup) {
        const index =
            SchematicMarkupTools.findGroupEndIndex(markup, 'schematic-scene') ??
            SchematicMarkupTools.findGroupEndIndex(
                markup,
                'schematic-content'
            ) ??
            markup.indexOf('</svg>')

        return index < 0 ? null : index
    }
}
