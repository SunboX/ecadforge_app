/**
 * Reads the area of a rendered PCB drawing in tests.
 */
export class PcbDrawingViewBox {
    /**
     * Parses a rendered SVG viewBox. A board that counts `y` up is drawn turned
     * over inside this area, so its `y` counts from `maxY`.
     * @param {string | null | undefined} value ViewBox attribute.
     * @returns {{ minX: number, minY: number, maxY: number, width: number, height: number }}
     */
    static parse(value) {
        const [minX, minY, width, height] = String(value || '')
            .trim()
            .split(/\s+/u)
            .map(Number)

        return { minX, minY, maxY: minY + height, width, height }
    }
}
