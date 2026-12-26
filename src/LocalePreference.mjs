/** @typedef {import('./I18n.mjs').AppLocale} AppLocale */

/** Shared by the first paint of the home page and the full interface. */
export class LocalePreference {
    static storageKey = 'ecadforge.locale'

    /**
     * A saved choice takes precedence over browser language preferences.
     * @param {{getItem?: (key: string) => string | null} | null} [storage] Optional storage override.
     * @returns {AppLocale}
     */
    static read(storage) {
        try {
            const source =
                storage === undefined ? globalThis.localStorage : storage
            const choice = LocalePreference.normalize(
                source?.getItem?.(LocalePreference.storageKey)
            )
            if (choice) return choice
        } catch {
            // Access to local storage may have been denied.
        }
        return LocalePreference.#readBrowserLocale()
    }

    /**
     * Reads the best supported locale from browser language preferences.
     * @returns {AppLocale}
     */
    static #readBrowserLocale() {
        if (typeof globalThis === 'undefined' || !globalThis.navigator) {
            return 'en'
        }

        const navigatorRef = globalThis.navigator
        const languages = Array.isArray(navigatorRef.languages)
            ? navigatorRef.languages
            : []
        const browserLocales = [...languages, navigatorRef.language]

        for (const browserLocale of browserLocales) {
            const locale = LocalePreference.normalize(browserLocale)
            if (locale) return locale
        }

        return 'en'
    }

    /**
     * Normalizes one locale identifier when a matching bundle exists.
     * @param {string | null | undefined} locale
     * @returns {AppLocale | null}
     */
    static normalize(locale) {
        const normalizedLocale = String(locale || '')
            .trim()
            .replace('_', '-')
        const language = normalizedLocale.toLowerCase()

        if (language === 'en' || language.startsWith('en-')) {
            return 'en'
        }

        if (language === 'de' || language.startsWith('de-')) {
            return 'de'
        }

        if (language === 'zh' || language === 'zh-cn') {
            return 'zh-CN'
        }

        if (language === 'vi' || language.startsWith('vi-')) {
            return 'vi'
        }

        if (language === 'fr' || language.startsWith('fr-')) {
            return 'fr'
        }

        if (language === 'es' || language.startsWith('es-')) {
            return 'es'
        }

        if (language === 'pt' || language.startsWith('pt-')) {
            return 'pt-BR'
        }

        return null
    }
}
