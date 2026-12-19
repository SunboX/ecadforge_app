/**
 * Computes colors the way browsers derive them in the OKLCH color space.
 */
export class OklchColor {
    /**
     * Derives a color that keeps hue and chroma of its origin and replaces the
     * lightness `l` with `offset - slope * l`.
     * @param {string} color Six-digit hex color.
     * @param {number} offset Lightness of a black origin.
     * @param {number} slope Lightness lost towards a white origin.
     * @returns {string} Six-digit hex color.
     */
    static invertLightness(color, offset, slope) {
        const [lightness, a, b] = OklchColor.#toOklab(color)
        return OklchColor.#fromOklab([offset - slope * lightness, a, b])
    }

    /**
     * Computes the WCAG contrast ratio of two colors.
     * @param {string} first Six-digit hex color.
     * @param {string} second Six-digit hex color.
     * @returns {number} Contrast ratio from 1 to 21.
     */
    static contrast(first, second) {
        const [lighter, darker] = [first, second]
            .map((color) => {
                const [red, green, blue] = OklchColor.#toLinear(color)
                return 0.2126 * red + 0.7152 * green + 0.0722 * blue
            })
            .sort((left, right) => right - left)
        return (lighter + 0.05) / (darker + 0.05)
    }

    /**
     * Converts a hex color to linear sRGB channels.
     * @param {string} color Six-digit hex color.
     * @returns {number[]} Linear channels from 0 to 1.
     */
    static #toLinear(color) {
        return [1, 3, 5].map((start) => {
            const channel =
                Number.parseInt(color.slice(start, start + 2), 16) / 255
            return channel <= 0.04045
                ? channel / 12.92
                : ((channel + 0.055) / 1.055) ** 2.4
        })
    }

    /**
     * Converts a hex color to OKLab.
     * @param {string} color Six-digit hex color.
     * @returns {number[]} Lightness and both opponent channels.
     */
    static #toOklab(color) {
        const [red, green, blue] = OklchColor.#toLinear(color)
        const [long, medium, short] = [
            0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue,
            0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue,
            0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue
        ].map(Math.cbrt)
        return [
            0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
            1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
            0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short
        ]
    }

    /**
     * Converts OKLab to a hex color and clips channels outside of sRGB.
     * @param {number[]} color Lightness and both opponent channels.
     * @returns {string} Six-digit hex color.
     */
    static #fromOklab([lightness, a, b]) {
        const [long, medium, short] = [
            lightness + 0.3963377774 * a + 0.2158037573 * b,
            lightness - 0.1055613458 * a - 0.0638541728 * b,
            lightness - 0.0894841775 * a - 1.291485548 * b
        ].map((channel) => channel ** 3)
        return (
            '#' +
            [
                4.0767416621 * long -
                    3.3077115913 * medium +
                    0.2309699292 * short,
                -1.2684380046 * long +
                    2.6097574011 * medium -
                    0.3413193965 * short,
                -0.0041960863 * long -
                    0.7034186147 * medium +
                    1.707614701 * short
            ]
                .map((channel) => {
                    const linear = Math.min(1, Math.max(0, channel))
                    const encoded =
                        linear <= 0.0031308
                            ? linear * 12.92
                            : 1.055 * linear ** (1 / 2.4) - 0.055
                    return Math.round(encoded * 255)
                        .toString(16)
                        .padStart(2, '0')
                })
                .join('')
        )
    }
}
