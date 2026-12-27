import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'
import { LateTexts } from './LateTexts.mjs'
import { PcbBaseDrawing } from './PcbBaseDrawing.mjs'
import { PcbViewMarkup } from './PcbViewMarkup.mjs'
import { PcbViewMount } from './PcbViewMount.mjs'
import { PcbViewRenderer } from './PcbViewRenderer.mjs'
import { SchematicSheetDrawing } from './SchematicSheetDrawing.mjs'
import { SchematicViewMount } from './SchematicViewMount.mjs'
import { SchematicViewRenderer } from './SchematicViewRenderer.mjs'

/**
 * A sheet or a board that was drawn while its document was still being read.
 * The finished document takes the drawing over, so it is drawn only once.
 */
export class EarlyDrawing {
    /** @type {string} */
    #view

    /** @type {string} */
    #fileName

    /** @type {string} Layout used by the worker before the document was ready. */
    #drawingSheet

    /** @type {{ attributes: { [name: string]: string }, toolbar: string, styles: { name: string, rules: string, attributes?: { [name: string]: string } }[], marks: string, tools: string, gate: string } | null} */
    #parts

    /** @type {PcbBaseDrawing | SchematicSheetDrawing} */
    #drawing

    /** @type {object | null} */
    #documentModel = null

    /**
     * @param {{ view: string, fileName: string, markup: string, drawingSheet?: string, key?: string, parts?: { attributes: { [name: string]: string }, toolbar: string, styles: { name: string, rules: string, attributes?: { [name: string]: string } }[], marks: string, tools: string, gate: string } }} data Drawing as the parser worker sends it.
     */
    constructor({ view, fileName, markup, drawingSheet = 'auto', key, parts }) {
        this.#drawingSheet = drawingSheet
        this.#view = view
        this.#fileName = fileName
        this.#parts = parts || null
        this.#drawing = parts
            ? new PcbBaseDrawing(markup, key)
            : new SchematicSheetDrawing(markup)
    }

    /**
     * Returns the view that shows the drawing.
     * @returns {string} Either `schematic` or `pcb`.
     */
    get view() {
        return this.#view
    }

    /**
     * Returns the finished document of the drawing.
     * @returns {object | null}
     */
    get documentModel() {
        return this.#documentModel
    }

    /**
     * Hands the drawing to its document.
     * @param {object[]} documents Finished documents of the load.
     * @returns {void}
     */
    finish(documents) {
        const documentModel = documents.find(
            (candidate) =>
                EcadDocumentType.fileName(candidate) === this.#fileName
        )
        if (!documentModel) return

        this.#documentModel = documentModel
        if (this.#parts) {
            PcbViewRenderer.adopt(documentModel, this.#drawing)
        } else {
            SchematicViewRenderer.adopt(
                documentModel,
                this.#drawing.markup,
                this.#drawingSheet
            )
        }
    }

    /**
     * Renders the view of the drawing.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {PcbViewMarkup | import('./SchematicViewMarkup.mjs').SchematicViewMarkup}
     */
    render(translate) {
        const parts = this.#parts
        if (!parts) return this.#drawing.select()

        return new PcbViewMarkup({
            ...parts,
            drawing: this.#drawing,
            toolbar: LateTexts.fill(parts.toolbar, translate),
            tools: LateTexts.fill(parts.tools, translate),
            gate: LateTexts.fill(parts.gate, translate)
        })
    }

    /**
     * Creates the mount that keeps the view in the page.
     * @param {HTMLElement} contentNode Mount node of the view.
     * @returns {PcbViewMount | SchematicViewMount}
     */
    createMount(contentNode) {
        return this.#parts
            ? new PcbViewMount(contentNode)
            : new SchematicViewMount(contentNode)
    }
}
