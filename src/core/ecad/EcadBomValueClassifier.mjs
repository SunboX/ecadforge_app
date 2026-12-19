/**
 * Ordered electrical quantities used to group BOM values by type. Values of
 * one quantity sort together before the next quantity starts.
 */
const QUANTITY_ORDER = [
    'resistance',
    'capacitance',
    'inductance',
    'frequency',
    'voltage',
    'current',
    'power',
    'number',
    'text',
    'empty'
]

/**
 * Decimal exponents of the SI multipliers accepted in front of a unit or as
 * a bare value suffix.
 */
const MULTIPLIER_EXPONENTS = {
    p: -12,
    P: -12,
    n: -9,
    N: -9,
    u: -6,
    U: -6,
    µ: -6,
    μ: -6,
    m: -3,
    k: 3,
    K: 3,
    M: 6,
    G: 9
}

/** Lowercase unit spellings mapped to their electrical quantity. */
const UNIT_QUANTITIES = {
    // Both the ohm sign and the Greek capital omega lowercase to this letter.
    ω: 'resistance',
    ohm: 'resistance',
    ohms: 'resistance',
    r: 'resistance',
    f: 'capacitance',
    h: 'inductance',
    hz: 'frequency',
    v: 'voltage',
    a: 'current',
    w: 'power'
}

/** Semantic component types mapped to the quantity their value describes. */
const COMPONENT_TYPE_QUANTITIES = {
    resistor: 'resistance',
    potentiometer: 'resistance',
    capacitor: 'capacitance',
    inductor: 'inductance',
    crystal: 'frequency',
    resonator: 'frequency',
    battery: 'voltage',
    voltage_source: 'voltage',
    current_source: 'current',
    fuse: 'current'
}

/** Reference designator class letters mapped to the quantity of the part. */
const DESIGNATOR_CLASS_QUANTITIES = {
    R: 'resistance',
    RN: 'resistance',
    RP: 'resistance',
    RV: 'resistance',
    VR: 'resistance',
    C: 'capacitance',
    L: 'inductance',
    Y: 'frequency'
}

const UNIT_PATTERN = '(Ω|Ω|[oO][hH][mM][sS]?|[hH][zZ]|[rRfFhHvVaAwW])'

/** A number with an optional multiplier and unit, such as 10k or 100nF. */
const PLAIN_VALUE_PATTERN = new RegExp(
    '^([+-]?\\d+(?:\\.\\d+)?)([pPnNuUµμmkKMG])?' + UNIT_PATTERN + '?$',
    'u'
)

/**
 * A number whose multiplier or unit letter replaces the decimal point, such
 * as 4k7, 4R7 or 3V3. Uppercase P, N and U stay out so that part numbers
 * like 1N4148 are not read as values.
 */
const INFIX_VALUE_PATTERN = new RegExp(
    '^([+-]?\\d+)([pnuµμmkKMGrRvV])(\\d+)' + UNIT_PATTERN + '?$',
    'u'
)

/** Whitespace between a number and its multiplier or unit, as in "10 kΩ". */
const DETACHED_UNIT_PATTERN = new RegExp(
    '(\\d)\\s+(?=(?:[pPnNuUµμmkKMG]?' +
        UNIT_PATTERN +
        '|[pPnNuUµμmkKMG])(?![\\p{L}\\p{N}]))',
    'gu'
)

/**
 * Classifies BOM value text into electrical quantities so values sort by
 * type first and by magnitude second.
 */
export class EcadBomValueClassifier {
    /**
     * Classifies one BOM value.
     * @param {unknown} value Raw BOM value text.
     * @param {{ componentType?: string, designators?: string[] }} [hints] Part context used when the value carries no unit.
     * @returns {{ quantity: string, rank: number, magnitude: number | null, text: string }}
     */
    static classify(value, hints = {}) {
        const text = String(value ?? '').trim()
        if (!text) return EcadBomValueClassifier.#result('empty', null, text)

        const tokens = EcadBomValueClassifier.#tokens(text)
        const hintQuantity = EcadBomValueClassifier.#hintQuantity(hints)
        const lead = tokens[0] || null
        if (!hintQuantity) {
            if (!lead) return EcadBomValueClassifier.#result('text', null, text)
            return EcadBomValueClassifier.#result(
                lead.quantity || 'number',
                lead.magnitude,
                text
            )
        }

        const chosen =
            // A value that names the unit of the part class is unambiguous.
            tokens.find((token) => token?.quantity === hintQuantity) ||
            // A multiplier without a unit, such as 100n, belongs to the part.
            tokens.find((token) => token?.scaled && !token.quantity) ||
            // Otherwise an explicit unit on the leading value wins.
            (lead?.quantity ? lead : null)
        if (chosen) {
            return EcadBomValueClassifier.#result(
                chosen.quantity || hintQuantity,
                chosen.magnitude,
                text
            )
        }
        // A bare number only counts in front, where the value is expected;
        // later numbers are usually package sizes or part number digits.
        return EcadBomValueClassifier.#result(
            hintQuantity,
            lead ? lead.magnitude : null,
            text
        )
    }

    /**
     * Compares two classified values. The quantity order never flips, so a
     * descending sort still lists resistors before capacitors.
     * @param {{ rank: number, magnitude: number | null, text: string }} left Left classification.
     * @param {{ rank: number, magnitude: number | null, text: string }} right Right classification.
     * @param {number} [direction] 1 for ascending and -1 for descending.
     * @returns {number}
     */
    static compare(left, right, direction = 1) {
        if (left.rank !== right.rank) return left.rank - right.rank

        const leftNumeric = left.magnitude !== null
        const rightNumeric = right.magnitude !== null
        // Values without a readable magnitude close their quantity group.
        if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1
        if (leftNumeric && left.magnitude !== right.magnitude) {
            return (left.magnitude - right.magnitude) * direction
        }

        return (
            left.text.localeCompare(right.text, undefined, {
                numeric: true,
                sensitivity: 'base'
            }) * direction
        )
    }

    /**
     * Builds one classification result.
     * @param {string} quantity Quantity name.
     * @param {number | null} magnitude Magnitude in base units.
     * @param {string} text Trimmed source text.
     * @returns {{ quantity: string, rank: number, magnitude: number | null, text: string }}
     */
    static #result(quantity, magnitude, text) {
        return {
            quantity,
            rank: QUANTITY_ORDER.indexOf(quantity),
            magnitude,
            text
        }
    }

    /**
     * Splits value text into parsed tokens. Tokens that are not electrical
     * values stay in the list as null so the leading position is preserved.
     * @param {string} text Trimmed value text.
     * @returns {({ quantity: string | null, magnitude: number, scaled: boolean } | null)[]}
     */
    static #tokens(text) {
        return (
            text
                // A comma between digits is a decimal separator.
                .replace(/(\d),(\d)/gu, '$1.$2')
                .replace(DETACHED_UNIT_PATTERN, '$1')
                .split(/[\s/;,@()_-]+/u)
                .filter(Boolean)
                .map((token) => EcadBomValueClassifier.#parseToken(token))
        )
    }

    /**
     * Parses one token into a quantity and a magnitude in base units.
     * @param {string} token Value token without separators.
     * @returns {{ quantity: string | null, magnitude: number, scaled: boolean } | null}
     */
    static #parseToken(token) {
        const infix = INFIX_VALUE_PATTERN.exec(token)
        if (infix) {
            const [, whole, marker, fraction, unit] = infix
            const markerQuantity = UNIT_QUANTITIES[marker.toLowerCase()]
            const scaled = marker in MULTIPLIER_EXPONENTS
            return {
                quantity:
                    EcadBomValueClassifier.#unitQuantity(unit) ||
                    (scaled ? null : markerQuantity),
                magnitude: EcadBomValueClassifier.#magnitude(
                    whole + '.' + fraction,
                    marker
                ),
                scaled
            }
        }

        const plain = PLAIN_VALUE_PATTERN.exec(token)
        if (!plain) return null
        const [, number, multiplier, unit] = plain
        return {
            quantity: EcadBomValueClassifier.#unitQuantity(unit),
            magnitude: EcadBomValueClassifier.#magnitude(number, multiplier),
            scaled: Boolean(multiplier)
        }
    }

    /**
     * Scales a decimal number by an SI multiplier. The exponent is applied
     * in decimal notation so that 100n and 0.1u yield the same number.
     * @param {string} number Decimal number text.
     * @param {string | undefined} multiplier SI multiplier letter.
     * @returns {number}
     */
    static #magnitude(number, multiplier) {
        return Number(number + 'e' + (MULTIPLIER_EXPONENTS[multiplier] || 0))
    }

    /**
     * Resolves the quantity named by one unit spelling.
     * @param {string | undefined} unit Unit text.
     * @returns {string | null}
     */
    static #unitQuantity(unit) {
        return unit ? UNIT_QUANTITIES[unit.toLowerCase()] || null : null
    }

    /**
     * Resolves the quantity implied by the part itself.
     * @param {{ componentType?: string, designators?: string[] }} hints Part context.
     * @returns {string | null}
     */
    static #hintQuantity(hints) {
        const componentType = String(hints?.componentType || '')
            .trim()
            .toLowerCase()
        if (COMPONENT_TYPE_QUANTITIES[componentType]) {
            return COMPONENT_TYPE_QUANTITIES[componentType]
        }

        const designators = Array.isArray(hints?.designators)
            ? hints.designators
            : []
        for (const designator of designators) {
            const letters = /^[A-Za-z]+/u.exec(String(designator).trim())
            const quantity =
                letters && DESIGNATOR_CLASS_QUANTITIES[letters[0].toUpperCase()]
            if (quantity) return quantity
        }
        return null
    }
}
