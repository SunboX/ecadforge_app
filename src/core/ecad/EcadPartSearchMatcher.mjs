import { EcadPartSearchText } from './EcadPartSearchText.mjs'

/**
 * Short terms that start with a number, such as `10`, `4.7`, or `10u`. Part
 * numbers and package names are full of such digits (`CL10B102KB8`,
 * `R_0402_1005Metric`), so finding them there says nothing about the part.
 */
const SHORT_NUMBER_PATTERN = /^\p{N}.{0,2}$/u

/** Characters with a meaning of their own in regular expressions. */
const PATTERN_SYNTAX = /[\\^$.*+?()[\]{}|/-]/gu

/** What may stand before a number: no digit and no decimal separator. */
const NUMBER_START = '(?:^|[^\\p{N}.,]|(?:^|[^\\p{N}])[.,])'

/** Separates designators and value of a part from its other parameters. */
const SECTION_SEPARATOR = '\n'

/**
 * Writes the search text of part rows and decides which rows a query keeps.
 */
export class EcadPartSearchMatcher {
    /**
     * Joins the parameters of one row to its search text.
     * @param {unknown[]} labels Designators and value, the texts a short number is looked up in.
     * @param {Iterable<unknown>} parameters Every other parameter of the row.
     * @returns {string} Lowercase search text.
     */
    static compose(labels, parameters) {
        const seen = new Set()
        return [labels, parameters]
            .map((values) =>
                EcadPartSearchMatcher.#normalizedValues(values, seen).join(' ')
            )
            .join(' ' + SECTION_SEPARATOR + ' ')
            .trim()
    }

    /**
     * Splits a query into lowercase terms that all have to match. A pasted
     * link or path is reduced the same way as the parameters of the parts.
     * @param {unknown} rawQuery Search query.
     * @returns {string[]}
     */
    static terms(rawQuery) {
        return String(rawQuery || '')
            .split(/\s+/u)
            .map((term) => EcadPartSearchText.normalize(term))
            .filter(Boolean)
    }

    /**
     * Decides for each row of a list whether a query keeps it. Short numbers
     * count at the start of a number in the designators and the value. Only
     * when that leaves no row at all, every term counts anywhere, so nothing
     * a part carries becomes impossible to find.
     * @param {unknown[]} searchTexts Search texts of all rows in the list.
     * @param {unknown} rawQuery Search query.
     * @returns {boolean[]} Whether each row stays visible.
     */
    static select(searchTexts, rawQuery) {
        const texts = searchTexts.map((text) => String(text || ''))
        const terms = EcadPartSearchMatcher.terms(rawQuery)
        const tests = terms.map((term) =>
            EcadPartSearchMatcher.#preciseTest(term)
        )
        const precise = texts.map((text) =>
            tests.every((matches) => matches(text))
        )
        if (precise.includes(true)) return precise

        return texts.map((text) => terms.every((term) => text.includes(term)))
    }

    /**
     * Builds the test one term has to pass before the list falls back to
     * matches anywhere.
     * @param {string} term Lowercase query term.
     * @returns {(searchText: string) => boolean}
     */
    static #preciseTest(term) {
        if (!SHORT_NUMBER_PATTERN.test(term)) {
            return (searchText) => searchText.includes(term)
        }

        const pattern = new RegExp(
            NUMBER_START + term.replace(PATTERN_SYNTAX, '\\$&'),
            'u'
        )
        return (searchText) =>
            pattern.test(searchText.split(SECTION_SEPARATOR, 1)[0])
    }

    /**
     * Returns the searchable texts of some values, each only once per row.
     * @param {Iterable<unknown>} values Parameter values.
     * @param {Set<string>} seen Texts the row already carries.
     * @returns {string[]}
     */
    static #normalizedValues(values, seen) {
        const texts = []
        for (const value of values) {
            // Line breaks inside a value must not end the section.
            const text = EcadPartSearchText.normalize(value).replace(
                /\s+/gu,
                ' '
            )
            if (!text || seen.has(text)) continue
            seen.add(text)
            texts.push(text)
        }
        return texts
    }
}
