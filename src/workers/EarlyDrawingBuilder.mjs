import { AppControllerDocumentSelection } from '../AppControllerDocumentSelection.mjs'
import { PcbLayerVisibilityModel } from '../core/PcbLayerVisibilityModel.mjs'
import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'
import { LateTexts } from '../ui/LateTexts.mjs'
import { PcbViewRenderer } from '../ui/PcbViewRenderer.mjs'
import { SchematicSheetDrawing } from '../ui/SchematicSheetDrawing.mjs'
import { SchematicViewRenderer } from '../ui/SchematicViewRenderer.mjs'

/** Stands for the id that the board gets once it is read. */
const DOCUMENT_ID = 'early-drawing'

/**
 * Draws the sheet or the board that a load shows first, while the rest of its
 * files and everything else about them are still being read.
 */
export class EarlyDrawingBuilder {
    /** @type {{ activeView?: string, drawingSheet?: string, adoptPreferredView?: boolean, chosenView?: string, preferredView?: string, preferredDocument?: string }} */
    #wish

    /** @type {(drawing: object) => void} */
    #onDrawing

    /** @type {string} */
    #view = ''

    /**
     * @param {{ activeView?: string, drawingSheet?: string, adoptPreferredView?: boolean, chosenView?: string, preferredView?: string, preferredDocument?: string }} wish What the page knows about the view that comes first.
     * @param {(drawing: object) => void} onDrawing Receives the drawing as data that can be sent to the page.
     */
    constructor(wish, onDrawing) {
        this.#wish = wish
        this.#onDrawing = onDrawing
    }

    /**
     * Returns the option for reading the files.
     * @returns {{ select: (outlines: object[]) => string, onNativeModel: (native: object, fileName: string, sourceNets?: object[]) => void }}
     */
    get firstDocument() {
        return {
            select: (outlines) => this.#select(outlines),
            onNativeModel: (native, fileName, sourceNets) =>
                this.#draw(native, fileName, sourceNets)
        }
    }

    /**
     * Chooses the document that the page will show, by the rules of the page.
     * @param {object[]} outlines Outlines of the documents.
     * @returns {string} Name of the source file, or an empty text when no sheet and no board comes first.
     */
    #select(outlines) {
        const wish = this.#wish
        const view = AppControllerDocumentSelection.resolveLoadedView(
            outlines,
            String(wish.activeView || ''),
            wish
        )
        if (!['schematic', 'pcb'].includes(view)) return ''

        const entries = outlines.map((documentModel, index) => ({
            id: String(index),
            documentModel
        }))
        const id = AppControllerDocumentSelection.resolveDocumentId(
            entries,
            view,
            AppControllerDocumentSelection.resolveLoadedDocumentId(
                entries,
                view,
                wish
            )
        )
        const outline = entries.find((entry) => entry.id === id)?.documentModel
        if (EcadDocumentType.kind(outline) !== view) return ''
        this.#view = view
        return EcadDocumentType.fileName(outline)
    }

    /**
     * Draws the chosen document. A library holds neither a sheet nor a board,
     * so its view shows the finished document only. The same goes for a drawing
     * that fails.
     * @param {object} native Native model.
     * @param {string} fileName Name of the source file.
     * @param {object[]} [sourceNets] Nets as the finished document will name them, from toolkits that do not keep the names of the file.
     * @returns {void}
     */
    #draw(native, fileName, sourceNets) {
        if (!native[this.#view]) return

        let drawing
        try {
            drawing =
                this.#view === 'pcb'
                    ? EarlyDrawingBuilder.#drawBoard(native, sourceNets)
                    : EarlyDrawingBuilder.#drawSheet(
                          native,
                          this.#wish.drawingSheet
                      )
        } catch {
            return
        }
        if (!drawing) return
        this.#onDrawing({ view: this.#view, fileName, ...drawing })
    }

    /**
     * Draws a sheet. The page adds what can be selected on it later.
     * @param {object} native Native model.
     * @param {string} [drawingSheet] Requested worksheet mode.
     * @returns {{ markup: string, drawingSheet?: string } | null} `null` for a sheet with nothing on it, whose document may open in another view.
     */
    static #drawSheet(native, drawingSheet) {
        const markup = SchematicViewRenderer.draw(native, {
            isSettled: true,
            drawingSheet
        })
        if (new SchematicSheetDrawing(markup).isEmpty) return null
        return drawingSheet ? { markup, drawingSheet } : { markup }
    }

    /**
     * Draws a board as a freshly opened one looks. Its tracks, pads, and areas
     * are marked with the names that their nets will have in the document.
     * @param {object} native Native model.
     * @param {object[]} [sourceNets] Nets as the finished document will name them.
     * @returns {{ key: string, markup: string, parts: object } | null} `null` when there is a message instead of a drawing.
     */
    static #drawBoard(native, sourceNets = []) {
        const hiddenLayers =
            PcbLayerVisibilityModel.withMechanicalDrawingsHiddenByDefault({}, [
                { id: DOCUMENT_ID, documentModel: native }
            ])
        const view = PcbViewRenderer.prepare(
            { ...native, nets: sourceNets },
            'top',
            LateTexts.mark,
            hiddenLayers[DOCUMENT_ID],
            [],
            '',
            {},
            '',
            { documentId: DOCUMENT_ID }
        )
        const { attributes, toolbar, drawing, styles, marks, tools, gate } =
            view
        if (drawing.isEmpty) return null

        return {
            key: drawing.key,
            markup: drawing.markup,
            parts: { attributes, toolbar, styles, marks, tools, gate }
        }
    }
}
