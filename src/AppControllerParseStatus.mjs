import { AppControllerMessages } from './AppControllerMessages.mjs'
import { EcadParseFailures } from './core/ecad/EcadParseFailures.mjs'

// English texts of the keys below for a controller without translations.
const FALLBACK_MESSAGES = {
    'status.loadedWithFailures':
        'Design loaded locally, but these files could not be opened:',
    'status.moreFailures': '{count} more files could not be opened.'
}

/**
 * Resolves the status a parse leaves once its documents are shown: loaded, or
 * loaded while some of the chosen files could not be opened.
 */
export class AppControllerParseStatus {
    /**
     * Returns the status of loaded documents. Files that could not be opened
     * are named in a message that stays until it is closed, because the
     * documents of the other files open in front of the failure.
     * @param {{ statusMessage?: string }} options Load options of the caller.
     * @param {{ diagnostics?: object[] }} parseResult Parse result.
     * @param {{ translate: (key: string) => string } | null} i18n Translations, if any.
     * @returns {{ parseStatus: 'ready' | 'error', statusMessage: string }} Status patch.
     */
    static loaded(options, parseResult, i18n) {
        return (
            AppControllerParseStatus.failed(parseResult, i18n) || {
                parseStatus: 'ready',
                statusMessage:
                    options?.statusMessage ||
                    AppControllerParseStatus.#translate(i18n, 'status.loaded')
            }
        )
    }

    /**
     * Returns the error that names the files of a parse that could not be
     * opened. A later batch, such as the project files that follow the first
     * document of a Git address, reports its failures this way also when it
     * opened no new document.
     * @param {{ diagnostics?: object[] }} parseResult Parse result.
     * @param {{ translate: (key: string) => string } | null} i18n Translations, if any.
     * @returns {{ parseStatus: 'error', statusMessage: string } | null} Status patch, or null when every file opened.
     */
    static failed(parseResult, i18n) {
        /**
         * Translates one key for this status.
         * @param {string} key Message key.
         * @returns {string} Message.
         */
        const translate = (key) =>
            AppControllerParseStatus.#translate(i18n, key)
        const failures = EcadParseFailures.of(parseResult?.diagnostics)
        if (!failures.length) return null

        return {
            parseStatus: 'error',
            statusMessage:
                translate('status.loadedWithFailures') +
                ' ' +
                EcadParseFailures.describe(failures, (count) =>
                    translate('status.moreFailures').replace(
                        '{count}',
                        String(count)
                    )
                )
        }
    }

    /**
     * Translates one key, or returns its English text without translations.
     * @param {{ translate: (key: string) => string } | null} i18n Translations, if any.
     * @param {string} key Message key.
     * @returns {string} Message.
     */
    static #translate(i18n, key) {
        if (i18n) return i18n.translate(key)
        return FALLBACK_MESSAGES[key] || AppControllerMessages.fallback(key)
    }
}
