import { EcadBomValueClassifier } from './EcadBomValueClassifier.mjs'

/** A formula or a variable that the CAD program has yet to fill in. */
const VARIABLE_PATTERN = /^=|\$\{/u

/** Everything between two words of a value, such as `RES_0603_4K7`. */
const SEPARATOR_PATTERN = /[^\p{L}\p{N}.,]+/u

/** Shortest start of a part number that still tells parts apart. */
const PART_NUMBER_START = 5

/**
 * Compares the values that two documents state for a part. Sheets and boards
 * write the same value in ways of their own: 100n is 0.1 µF, and the name of
 * a library part holds the bare value among further words.
 */
export class EcadPartValue {
    /**
     * Tells whether a text states a value. Marks for an empty value have
     * neither letters nor digits.
     * @param {string} value Candidate text.
     * @returns {boolean}
     */
    static isStated(value) {
        return /[\p{L}\p{N}]/u.test(value) && !VARIABLE_PATTERN.test(value)
    }

    /**
     * Tells whether two values may mean the same.
     * @param {string} left First value.
     * @param {string} right Second value.
     * @returns {boolean}
     */
    static isAlike(left, right) {
        const size = EcadPartValue.#size(left)
        if (size !== null && size === EcadPartValue.#size(right)) return true

        const [short, long] = [left, right]
            .map((value) => value.split(SEPARATOR_PATTERN).filter(Boolean))
            .sort((one, other) => one.join('').length - other.join('').length)
        return (
            short.length > 0 &&
            short.every((word) =>
                long.some((other) => EcadPartValue.#isSameWord(word, other))
            )
        )
    }

    /**
     * Tells whether two words mean the same. Part numbers may lack the letters
     * at the end that stand for the case and the packing.
     * @param {string} left First word.
     * @param {string} right Second word.
     * @returns {boolean}
     */
    static #isSameWord(left, right) {
        const [short, long] = [left.toLowerCase(), right.toLowerCase()].sort(
            (one, other) => one.length - other.length
        )
        if (short === long) return true
        if (
            short.length >= PART_NUMBER_START &&
            /\d/u.test(short) &&
            long.startsWith(short)
        ) {
            return true
        }

        const size = EcadPartValue.#size(left)
        return size !== null && size === EcadPartValue.#size(right)
    }

    /**
     * Reads the size at the start of a value.
     * @param {string} value Value or one word of it.
     * @returns {number | null} Size in base units, or null for a text.
     */
    static #size(value) {
        return EcadBomValueClassifier.classify(value).magnitude
    }
}
