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
    static #drawings = new FrozenDocumentCache()

    /** @type {WeakMap<object, string>} */
    static #adoptedMarkups = new WeakMap()

    /**
     * Renders one schematic document with app-owned SVG post-processing.
     * @param {object} documentModel Document model.
     * @param {string} [selectedComponentKey] Selected component key.
     * @param {string} [selectedNetName] Selected net name.
     * @param {{ showNetGeometryDiagnostics?: boolean, netGeometryDiagnostics?: object }} [options] Render options.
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
                selectedNetName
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
     * @returns {import('./SchematicViewMarkup.mjs').SchematicViewMarkup}
     */
    static prepare(
        documentModel,
        selectedComponentKey = '',
        selectedNetName = ''
    ) {
        return SchematicViewRenderer.#drawings
            .resolve(documentModel, () =>
                SchematicViewRenderer.#createDrawing(documentModel)
            )
            .select(selectedComponentKey, selectedNetName)
    }

    /**
     * Draws a sheet without anything that can be selected on it.
     * @param {object} documentModel Document model, or the native model of one.
     * @param {{ isSettled?: boolean }} [options] Whether a native model comes right from the parser.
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
     * @returns {void}
     */
    static adopt(documentModel, markup) {
        SchematicViewRenderer.#adoptedMarkups.set(documentModel, markup)
    }

    /**
     * Draws a sheet and finds its symbols and nets.
     * @param {object} documentModel Document model.
     * @returns {SchematicSheetDrawing}
     */
    static #createDrawing(documentModel) {
        const markup =
            SchematicViewRenderer.#adoptedMarkups.get(documentModel) ??
            SchematicViewRenderer.draw(documentModel)

        return new SchematicSheetDrawing(markup, {
            symbols: SchematicComponentHighlightRenderer.resolve(
                markup,
                documentModel
            ),
            nets: SchematicNetHighlightRenderer.resolve(markup, documentModel)
        })
    }
}
