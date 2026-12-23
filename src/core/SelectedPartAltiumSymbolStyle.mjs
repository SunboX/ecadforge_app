/** Color that KiCad rows state for a line whose file names no color. */
const DEFAULT_INK = '#1f2430'

/** Color of the sheet, which shows through areas that are not solid. */
const SHEET = 255

/**
 * Brings the colors of a drawn symbol into the form that the Altium export takes.
 */
export class SelectedPartAltiumSymbolStyle {
    /**
     * Reads the colors of a drawing. An area without a color of its own shows
     * the color of symbol bodies. Altium Designer picks the colors that are
     * left out.
     * @param {Record<string, any>} row Row of the sheet.
     * @param {{ isFilled?: boolean }} [options] Whether the drawing is an area. The row tells it otherwise.
     * @returns {{ color?: string, filled: boolean, fillColor?: string, fillStyle?: 'body' | 'line' }}
     */
    static of(row, { isFilled = row.is_filled === true } = {}) {
        const line = row.color ?? row.stroke_color
        const color = SelectedPartAltiumSymbolStyle.#hex(line)
        const stated = color && color !== DEFAULT_INK ? { color } : {}
        const fill = row.fill_color
        if (!isFilled || SelectedPartAltiumSymbolStyle.#isClear(fill)) {
            return { ...stated, filled: false }
        }

        const fillColor = SelectedPartAltiumSymbolStyle.#hex(fill)
        if (!fillColor) return { ...stated, filled: true, fillStyle: 'body' }
        return fillColor === color
            ? { ...stated, filled: true, fillStyle: 'line' }
            : { ...stated, filled: true, fillColor }
    }

    /**
     * Returns a color as `#rrggbb`. Altium Designer has no areas that let a part
     * of the light through, so these get the color that they show on the sheet.
     * @param {unknown} color Color of a row, such as `#a02020` or `rgba(160,32,32,0.5)`.
     * @returns {string | undefined}
     */
    static #hex(color) {
        const channels = SelectedPartAltiumSymbolStyle.#channels(color)
        if (!channels) return undefined
        const [red, green, blue, alpha] = channels
        return (
            '#' +
            [red, green, blue]
                .map((value) => Math.round(SHEET + (value - SHEET) * alpha))
                .map((value) => Math.min(255, Math.max(0, value)))
                .map((value) => value.toString(16).padStart(2, '0'))
                .join('')
        )
    }

    /**
     * Tells whether a color cannot be seen.
     * @param {unknown} color Color of a row.
     * @returns {boolean}
     */
    static #isClear(color) {
        return (
            /^(?:none|transparent)$/iu.test(String(color ?? '')) ||
            SelectedPartAltiumSymbolStyle.#channels(color)?.[3] === 0
        )
    }

    /**
     * Splits a color into red, green, and blue up to 255 and its opacity.
     * @param {unknown} color Color of a row.
     * @returns {number[] | null}
     */
    static #channels(color) {
        const text = String(color ?? '').trim()
        const digits = /^#([\da-f]{3,8})$/iu.exec(text)?.[1]
        if (digits && [3, 4, 6, 8].includes(digits.length)) {
            const long =
                digits.length < 6 ? digits.replace(/./gu, '$&$&') : digits
            const [red, green, blue, alpha = 255] = long
                .match(/../gu)
                .map((pair) => parseInt(pair, 16))
            return [red, green, blue, alpha / 255]
        }
        const values = /^rgba?\(([^)]*)\)$/iu
            .exec(text)?.[1]
            .split(/[\s,/]+/u)
            .filter(Boolean)
            .map(Number)
        if (!values || values.length < 3 || !values.every(Number.isFinite)) {
            return null
        }
        return [...values.slice(0, 3), Math.min(1, Math.max(0, values[3] ?? 1))]
    }
}
