/**
 * Orders names the way people do: `R2` comes before `R10`, and upper and lower
 * case do not matter.
 */
export class NaturalTextOrder {
    // A comparison without a collator of its own creates one every time.
    static #collator = new Intl.Collator(undefined, {
        numeric: true,
        sensitivity: 'base'
    })

    /**
     * Compares two names for sorting.
     * @param {string} left First name.
     * @param {string} right Second name.
     * @returns {number}
     */
    static compare(left, right) {
        return NaturalTextOrder.#collator.compare(left, right)
    }
}
