import { ManufacturingService } from 'circuitjson-toolkit/manufacturing'
import { EcadCircuitJsonContext } from '../core/ecad/EcadCircuitJsonContext.mjs'
import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import { UiText } from './UiText.mjs'

// Message keys of the button labels by manufacturing export id.
const LABEL_KEYS = {
    'fabrication-notes-json': 'sidebar.exportFabricationNotes',
    'pick-place-csv': 'sidebar.exportPickPlace',
    'routing-dsn': 'sidebar.exportRoutingDsn'
}

/**
 * Builds sidebar download action definitions for manufacturing metadata.
 */
export class ViewerSidebarManufacturingActions {
    /**
     * Builds available manufacturing download actions.
     * @param {object} documentModel Parsed document model.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @returns {{ attribute: string, label: string }[]}
     */
    static build(documentModel, translate = null) {
        const t = UiText.createTranslator(translate)
        if (EcadFormatRegistry.isCircuitJsonDocument(documentModel)) {
            // The shared context keeps the list for the next time.
            return ManufacturingService.listExports(
                EcadCircuitJsonContext.prepare(documentModel)
            )
                .filter((entry) => entry.status === 'available')
                .map((entry) => ({
                    attribute:
                        'data-pcb-assembly-export-format="' + entry.id + '"',
                    label: LABEL_KEYS[entry.id]
                        ? t(LABEL_KEYS[entry.id])
                        : entry.id
                }))
        }

        const manufacturing = documentModel?.manufacturing || {}
        const actions = []

        if (Array.isArray(manufacturing.pickAndPlaceRows)) {
            if (manufacturing.pickAndPlaceRows.length) {
                actions.push({
                    attribute:
                        'data-pcb-assembly-export-format="pick-place-csv"',
                    label: t(LABEL_KEYS['pick-place-csv'])
                })
            }
        }

        if (String(manufacturing.routingDsn || '').trim()) {
            actions.push({
                attribute: 'data-pcb-assembly-export-format="routing-dsn"',
                label: t(LABEL_KEYS['routing-dsn'])
            })
        }

        if (
            Array.isArray(manufacturing.fabricationNotes) &&
            manufacturing.fabricationNotes.length
        ) {
            actions.push({
                attribute:
                    'data-pcb-assembly-export-format="fabrication-notes-json"',
                label: t(LABEL_KEYS['fabrication-notes-json'])
            })
        }

        return actions
    }
}
