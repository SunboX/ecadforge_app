import { AppControllerPcbAssemblyExport } from './AppControllerPcbAssemblyExport.mjs'
import { AppControllerSelectedPartExport } from './AppControllerSelectedPartExport.mjs'

/**
 * Connects the export controls of the view with the export handlers.
 */
export class AppControllerExportBindings {
    /**
     * Binds the selected-part and PCB assembly exports of the view. Each
     * handler receives the collaborators together with the requested change.
     * @param {{ state: object, view: { bindSelectedPartExport?: (handler: (change: object) => Promise<void>) => void, bindPcbAssemblyExport?: (handler: (change: object) => Promise<void>) => void }, selectedPartExportService: object, pcbAssemblyExportService: object, modelSearchService?: object | null, translate: (key: string) => string }} options Controller collaborators.
     * @returns {void}
     */
    static bind(options) {
        options.view.bindSelectedPartExport?.((change) =>
            AppControllerSelectedPartExport.handle({ ...options, change })
        )
        options.view.bindPcbAssemblyExport?.((change) =>
            AppControllerPcbAssemblyExport.handle({ ...options, change })
        )
    }
}
