import { UiText } from './UiText.mjs'

// Characters for private use, which no text of the app contains.
const START = '\uE000'
const END = '\uE001'

const MARKED_KEYS = new RegExp(START + '([\\w.]+)' + END, 'gu')

/**
 * Leaves open the texts of markup that is rendered where the language of the
 * page is not known, for example in a worker.
 */
export class LateTexts {
    /**
     * Stands in for a translation and marks the place of its text.
     * @param {string} key Message key.
     * @returns {string}
     */
    static mark(key) {
        return START + key + END
    }

    /**
     * Fills all marked places.
     * @param {string} markup Markup with marked places.
     * @param {((key: string) => string) | null | undefined} translate Translation lookup.
     * @returns {string}
     */
    static fill(markup, translate) {
        return markup.replace(MARKED_KEYS, (_mark, key) =>
            LateTexts.#escapeHtml(UiText.translate(translate, key))
        )
    }

    /**
     * Escapes markup text.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
