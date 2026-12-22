import { CircuitJsonBomBuilder } from 'circuitjson-toolkit/extensions'
import { EcadCircuitJsonContext } from './EcadCircuitJsonContext.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'

/**
 * Resolves grouped BOM rows from native or canonical documents.
 */
export class EcadDocumentBom {
    /**
     * Returns stable grouped BOM rows without decorating the source document.
     * @param {unknown} documentModel Loaded document.
     * @returns {object[]} Grouped BOM rows.
     */
    static resolve(documentModel) {
        if (!EcadFormatRegistry.isCircuitJsonDocument(documentModel)) {
            return Array.isArray(documentModel?.bom) ? documentModel.bom : []
        }

        const context = EcadCircuitJsonContext.prepare(documentModel)
        return context.getOrCreateDerived('bom', 'app-rows-v1', () =>
            CircuitJsonBomBuilder.build(context.model)
        )
    }

    /**
     * Returns the value that the BOM states for one source component. Unlike a
     * reference, the id of a source component names a single part.
     * @param {unknown} documentModel Loaded document.
     * @param {string} sourceComponentId Id of the source component.
     * @returns {string | null} Value, or null when the document has no such row.
     */
    static componentValue(documentModel, sourceComponentId) {
        if (
            !sourceComponentId ||
            !EcadFormatRegistry.isCircuitJsonDocument(documentModel)
        ) {
            return null
        }

        const context = EcadCircuitJsonContext.prepare(documentModel, {
            indexes: ['elements']
        })
        const values = context.getOrCreateDerived('bom', 'values-v1', () => {
            const sources =
                context
                    .getIndex('elements')
                    .elementsByType.get('source_component') || []
            return new Map(
                sources.map((source) => [
                    source.source_component_id,
                    String(
                        CircuitJsonBomBuilder.build([source])[0]?.value ?? ''
                    )
                ])
            )
        })
        return values.get(sourceComponentId) ?? null
    }
}
