/**
 * English status texts for when no language file could be loaded.
 * @type {Record<string, string>}
 */
const FALLBACK_MESSAGES = {
    'status.ready':
        'Drop .PcbDoc, .SchDoc, .kicad_pcb, Gerber/Excellon files, fabrication ZIPs, or KiCad project files here. Files are processed locally in your browser.',
    'status.loading': 'Parsing ECAD files in the browser...',
    'status.loaded':
        'Design loaded locally. Use the tabs to inspect PCB, schematic, 3D view, BOM and diagnostics.',
    'status.invalidFile':
        'This file type is not supported yet. ECAD Forge currently supports selected Altium, KiCad, Gerber, and CircuitJSON design files. Try a sample project or open a supported board, schematic, or fabrication file.',
    'status.assetsAdded':
        'Companion libraries and 3D assets added to the current session.',
    'status.localeChanged': 'Language updated.',
    'status.unknownSample': 'Unknown sample project.',
    'status.loadingSample': 'Loading sample project locally in your browser...',
    'status.loadedSample':
        'This sample project is parsed locally in your browser. Try switching between schematic, PCB, 3D, BOM and diagnostics.',
    'status.loadingGithub':
        'Loading the Git source. Parsing still happens locally in your browser...',
    'status.loadedGithub':
        'Design loaded locally. The external file was fetched from GitHub or GitLab, then parsed in your browser.',
    'status.browserFetchUnavailable': 'Browser fetch is unavailable.',
    'status.sampleLoadHttp': 'Could not load sample file. HTTP',
    'status.noDocuments': 'Parser did not return any documents.',
    'status.folderNoSupportedFiles':
        'No supported design file was found in this folder or its subfolders. Choose a folder with Altium, KiCad, Gerber, or CircuitJSON files.',
    'status.folderUnreadable':
        'The folder could not be read, so nothing was opened. Check that it still exists and that your browser may access it, then try again.',
    'status.refreshing': 'Refreshing viewer to load the latest renderer...',
    'scene3d.autoSearchModels': 'Auto-search missing models',
    'scene3d.modelSearchHint':
        'When enabled, ECAD Forge may fetch missing STEP or WRL models from known KiCad model paths or the configured component source.'
}

/**
 * Resolves AppController fallback messages, the status they are shown with, and
 * coarse parser error buckets.
 */
export class AppControllerMessages {
    /**
     * Returns a fallback status text when i18n is disabled.
     * @param {string} key Message key.
     * @returns {string}
     */
    static fallback(key) {
        return FALLBACK_MESSAGES[key] || key
    }

    /**
     * Returns a copy of every fallback status text by key, so that the
     * language files can be checked against it.
     * @returns {Record<string, string>}
     */
    static fallbackMessages() {
        return { ...FALLBACK_MESSAGES }
    }

    /**
     * Resolves the parse status after a step that succeeded without parsing. It
     * settles an earlier failure and leaves a parse in progress alone.
     * @param {{ parseStatus: string, documents: object[] }} snapshot App state snapshot.
     * @returns {string}
     */
    static resolveSettledStatus(snapshot) {
        if (snapshot.parseStatus !== 'error') return snapshot.parseStatus
        return snapshot.documents.length ? 'ready' : 'idle'
    }

    /**
     * Normalizes an error message.
     * @param {unknown} error Error value.
     * @returns {string}
     */
    static getErrorMessage(error) {
        if (error instanceof Error && error.message) {
            return error.message
        }
        return 'Unknown parser error.'
    }

    /**
     * Resolves a coarse analytics error bucket.
     * @param {unknown} error Error value.
     * @returns {string}
     */
    static resolveErrorBucket(error) {
        const message =
            AppControllerMessages.getErrorMessage(error).toLowerCase()
        if (message.includes('not supported')) return 'unsupported_file'
        if (message.includes('http')) return 'http'
        if (message.includes('cors') || message.includes('network')) {
            return 'network_or_cors'
        }
        return 'parse'
    }
}
