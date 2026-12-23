/**
 * @typedef {{ x: number, y: number, width: number, height: number }} SvgViewBox
 * @typedef {{ left: number, top: number, width: number, height: number }} SvgViewportBox
 */

/**
 * Computes where the browser draws the viewBox of an SVG inside its box.
 */
export class SvgViewportGeometry {
    /**
     * Resolves the place and the scale of a viewBox.
     * @param {SvgViewportBox} box Box that the drawing fills.
     * @param {SvgViewBox} viewBox Shown part of the drawing.
     * @param {unknown} preserveAspectRatio Value of the attribute with this name.
     * @returns {{ left: number, top: number, scaleX: number, scaleY: number } | null}
     */
    static resolve(box, viewBox, preserveAspectRatio) {
        if (
            box.width <= 0 ||
            box.height <= 0 ||
            viewBox.width <= 0 ||
            viewBox.height <= 0
        ) {
            return null
        }

        const { align, meetOrSlice } =
            SvgViewportGeometry.#parseAspectRatio(preserveAspectRatio)
        const scaleX = box.width / viewBox.width
        const scaleY = box.height / viewBox.height

        if (align === 'none') {
            return { left: box.left, top: box.top, scaleX, scaleY }
        }

        const scale =
            meetOrSlice === 'slice'
                ? Math.max(scaleX, scaleY)
                : Math.min(scaleX, scaleY)

        return {
            left:
                box.left +
                SvgViewportGeometry.#alignmentOffset(
                    align,
                    'x',
                    box.width - viewBox.width * scale
                ),
            top:
                box.top +
                SvgViewportGeometry.#alignmentOffset(
                    align,
                    'y',
                    box.height - viewBox.height * scale
                ),
            scaleX: scale,
            scaleY: scale
        }
    }

    /**
     * Parses the value of a preserveAspectRatio attribute.
     * @param {unknown} value Attribute value.
     * @returns {{ align: string, meetOrSlice: 'meet' | 'slice' }}
     */
    static #parseAspectRatio(value) {
        const tokens = String(value || '')
            .trim()
            .split(/\s+/)
        const align = tokens.find((token) =>
            /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max))$/.test(token)
        )

        return {
            align: align || 'xMidYMid',
            meetOrSlice: tokens.includes('slice') ? 'slice' : 'meet'
        }
    }

    /**
     * Resolves one axis offset from an alignment keyword.
     * @param {string} align Alignment keyword.
     * @param {'x' | 'y'} axis Axis to resolve.
     * @param {number} room Room that the drawing leaves on this axis.
     * @returns {number}
     */
    static #alignmentOffset(align, axis, room) {
        const prefix = axis === 'x' ? 'x' : 'Y'
        if (align.includes(prefix + 'Max')) return room
        return align.includes(prefix + 'Mid') ? room / 2 : 0
    }
}
