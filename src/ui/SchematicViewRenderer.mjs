import { FrozenDocumentCache } from '../core/FrozenDocumentCache.mjs'
import { EcadRendererService } from '../core/ecad/EcadRendererService.mjs'
import { SchematicComponentHighlightRenderer } from './SchematicComponentHighlightRenderer.mjs'
import { SchematicNetDiagnosticOverlayRenderer } from './SchematicNetDiagnosticOverlayRenderer.mjs'
import { SchematicNetHighlightRenderer } from './SchematicNetHighlightRenderer.mjs'
import { SchematicSheetDrawing } from './SchematicSheetDrawing.mjs'
import { SvgPanelChromeStripper } from './SvgPanelChromeStripper.mjs'

/**
 * Renders schematic SVG content for the main viewer pane.
 */
export class SchematicViewRenderer {
    static #manualDrawings = new WeakMap()

    static #drawings = {
        source: new FrozenDocumentCache(),
        empty: new FrozenDocumentCache()
    }

    /** @type {WeakMap<object, { markup: string, layout: string }>} */
    static #adoptedMarkups = new WeakMap()

    /**
     * Renders one schematic document with app-owned SVG post-processing.
     * @param {object} documentModel Document model.
     * @param {string} [selectedComponentKey] Selected component key.
     * @param {string} [selectedNetName] Selected net name.
     * @param {{ drawingSheet?: string, worksheet?: object, showNetGeometryDiagnostics?: boolean, netGeometryDiagnostics?: object }} [options] Render options.
     * @returns {string}
     */
    static render(
        documentModel,
        selectedComponentKey = '',
        selectedNetName = '',
        options = {}
    ) {
        return SchematicNetDiagnosticOverlayRenderer.inject(
            SchematicViewRenderer.prepare(
                documentModel,
                selectedComponentKey,
                selectedNetName,
                options.drawingSheet,
                options.worksheet
            ).toString(),
            documentModel,
            {
                enabled: Boolean(options.showNetGeometryDiagnostics),
                diagnostics: options.netGeometryDiagnostics
            }
        )
    }

    /**
     * Renders one schematic document in parts, so that another selection does
     * not need the whole drawing again.
     * @param {object} documentModel Document model.
     * @param {string} [selectedComponentKey] Selected component key.
     * @param {string} [selectedNetName] Selected net name.
     * @param {string} [drawingSheet] Drawing sheet preference.
     * @param {object} [worksheet] Parsed KiCad worksheet selected by the user.
     * @returns {import('./SchematicViewMarkup.mjs').SchematicViewMarkup}
     */
    static prepare(
        documentModel,
        selectedComponentKey = '',
        selectedNetName = '',
        drawingSheet = 'auto',
        worksheet
    ) {
        const layout = EcadRendererService.drawingSheetFor(
            documentModel,
            drawingSheet
        )
        // Template identity keeps new contents distinct even for equal filenames.
        // Old templates and their cached drawings can be collected after reset.
        const manual = layout === 'source' ? worksheet : null
        let drawings = SchematicViewRenderer.#drawings[layout]
        if (manual) {
            drawings = SchematicViewRenderer.#manualDrawings.get(manual)
            if (!drawings) {
                drawings = new FrozenDocumentCache()
                SchematicViewRenderer.#manualDrawings.set(manual, drawings)
            }
        }
        return drawings
            .resolve(documentModel, () =>
                SchematicViewRenderer.#createDrawing(
                    documentModel,
                    layout,
                    manual
                )
            )
            .select(selectedComponentKey, selectedNetName)
    }

    /**
     * Draws a sheet without anything that can be selected on it.
     * @param {object} documentModel Document model, or the native model of one.
     * @param {{ isSettled?: boolean, drawingSheet?: string, worksheet?: object }} [options] Parsed model and layout options.
     * @returns {string}
     */
    static draw(documentModel, options = {}) {
        return SvgPanelChromeStripper.stripMetadataHeader(
            EcadRendererService.renderSchematic(documentModel, options)
        )
    }

    /**
     * Takes over the drawing of a document, for example one that was made
     * before the document was complete.
     * @param {object} documentModel Document model.
     * @param {string} markup Drawing as `draw` returns it.
     * @param {string} [drawingSheet] Preference used by the worker.
     * @returns {void}
     */
    static adopt(documentModel, markup, drawingSheet = 'auto') {
        const layout = EcadRendererService.drawingSheetFor(
            documentModel,
            drawingSheet
        )
        SchematicViewRenderer.#adoptedMarkups.set(documentModel, {
            markup,
            layout
        })
    }

    /**
     * Draws a sheet and finds its symbols and nets.
     * @param {object} documentModel Document model.
     * @param {'source' | 'empty'} layout Resolved mode of this drawing.
     * @param {object} [worksheet] Selected drawing sheet.
     * @returns {SchematicSheetDrawing}
     */
    static #createDrawing(documentModel, layout, worksheet) {
        const adopted = SchematicViewRenderer.#adoptedMarkups.get(documentModel)
        const markup =
            !worksheet && adopted?.layout === layout
                ? adopted.markup
                : SchematicViewRenderer.draw(documentModel, {
                      drawingSheet: layout,
                      worksheet
                  })

        return new SchematicSheetDrawing(markup, {
            symbols: SchematicComponentHighlightRenderer.resolve(
                markup,
                documentModel
            ),
            nets: SchematicNetHighlightRenderer.resolve(markup, documentModel)
        })
    }
}
