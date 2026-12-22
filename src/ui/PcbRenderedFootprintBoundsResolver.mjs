import { SvgAffineMatrix } from './SvgAffineMatrix.mjs'
import { SvgBounds } from './SvgBounds.mjs'
import { SvgShapeBoundsResolver } from './SvgShapeBoundsResolver.mjs'
import { SvgTagAttributes } from './SvgTagAttributes.mjs'

/**
 * Resolves selected-footprint marker bounds from rendered PCB SVG elements.
 */
export class PcbRenderedFootprintBoundsResolver {
    /** Elements whose content is not drawn where it stands. */
    static #UNDRAWN = new Set([
        'clippath',
        'defs',
        'marker',
        'mask',
        'pattern',
        'symbol'
    ])

    /**
     * Resolves marker bounds in the coordinates of the drawing around all
     * shapes of one part, whatever groups and transforms they lie in.
     * @param {string} markup Renderer-owned SVG markup.
     * @param {{ key: string, isShared: boolean, footprintId: string, componentIndex: number | null }} part Selected part as the drawing marks it.
     * @param {{ width: number, height: number } | null} viewBox SVG viewBox.
     * @returns {{ x: number, y: number, width: number, height: number, rx: number } | null}
     */
    static resolveMarkerBounds(markup, part, viewBox) {
        const bounds = PcbRenderedFootprintBoundsResolver.#drawnBounds(
            String(markup),
            PcbRenderedFootprintBoundsResolver.#partMarks(part)
        )
        if (!bounds) return null

        return PcbRenderedFootprintBoundsResolver.#expandMarkerBounds(
            bounds,
            PcbRenderedFootprintBoundsResolver.#resolveMarkerMargin(
                bounds,
                viewBox
            )
        )
    }

    /**
     * Resolves the root SVG viewBox.
     * @param {string} markup Renderer-owned SVG markup.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number, width: number, height: number } | null}
     */
    static resolveSvgViewBox(markup) {
        const match = String(markup).match(/<svg\b[^>]*\bviewBox="([^"]+)"/)
        const values = String(match?.[1] || '')
            .trim()
            .split(/[\s,]+/)
            .map(Number)
        if (
            values.length < 4 ||
            values.some((value) => !Number.isFinite(value)) ||
            values[2] <= 0 ||
            values[3] <= 0
        ) {
            return null
        }

        return {
            minX: values[0],
            minY: values[1],
            maxX: values[0] + values[2],
            maxY: values[1] + values[3],
            width: values[2],
            height: values[3]
        }
    }

    /**
     * Returns true when marker bounds overlap the visible SVG coordinate area.
     * @param {{ x: number, y: number, width: number, height: number }} bounds Marker bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number } | null} viewBox SVG viewBox.
     * @returns {boolean}
     */
    static boundsOverlapViewBox(bounds, viewBox) {
        if (!viewBox) return true

        return (
            bounds.x <= viewBox.maxX &&
            bounds.x + bounds.width >= viewBox.minX &&
            bounds.y <= viewBox.maxY &&
            bounds.y + bounds.height >= viewBox.minY
        )
    }

    /**
     * Lists the attributes that mark elements of one part. Elements of parts
     * with a shared reference are told apart by the ids of the native model.
     * @param {{ key: string, isShared: boolean, footprintId: string, componentIndex: number | null }} part Selected part.
     * @returns {string[]} Beginnings or whole texts of attributes.
     */
    static #partMarks(part) {
        const mark = (name, value, end = '"') =>
            ' ' +
            name +
            '="' +
            PcbRenderedFootprintBoundsResolver.#escapeHtml(value) +
            end
        const marks = part.isShared
            ? [
                  part.footprintId &&
                      mark('data-footprint-id', part.footprintId),
                  part.componentIndex !== null &&
                      mark('data-component-index', part.componentIndex)
              ].filter(Boolean)
            : []

        return marks.length
            ? marks
            : [
                  mark('data-footprint-id', 'footprint:' + part.key + ':', ''),
                  mark('data-component', part.key)
              ]
    }

    /**
     * Walks through the drawing and collects the shapes of one part. Shapes
     * in a marked group belong to the part like marked shapes. Texts do not
     * count, since references may lie far beside their part.
     * @param {string} markup SVG markup.
     * @param {string[]} marks Attributes that mark the part.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static #drawnBounds(markup, marks) {
        if (!marks.some((mark) => markup.includes(mark))) return null

        const open = []
        let bounds = null
        for (const [, slash, rawName, attributes] of markup.matchAll(
            /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g
        )) {
            const name = rawName.toLowerCase()
            if (slash) {
                PcbRenderedFootprintBoundsResolver.#close(open, name)
                continue
            }

            const parent = open.at(-1) || null
            const isShape = SvgShapeBoundsResolver.isShape(name)
            const isOwned =
                Boolean(parent?.isOwned) ||
                marks.some((mark) => attributes.includes(mark))
            const element = {
                name,
                parent,
                attributes,
                isOwned,
                isSkipped:
                    Boolean(parent?.isSkipped) ||
                    PcbRenderedFootprintBoundsResolver.#UNDRAWN.has(name) ||
                    (isOwned &&
                        PcbRenderedFootprintBoundsResolver.#isText(attributes))
            }
            if (isShape && isOwned && !element.isSkipped) {
                bounds = SvgBounds.merge(
                    bounds,
                    PcbRenderedFootprintBoundsResolver.#shapeBounds(element)
                )
            }
            if (!attributes.endsWith('/')) open.push(element)
        }

        return bounds
    }

    /**
     * Closes the innermost open element of a name and all elements in it.
     * @param {{ name: string }[]} open Open elements.
     * @param {string} name Tag name.
     * @returns {void}
     */
    static #close(open, name) {
        const index = open.findLastIndex((element) => element.name === name)
        if (index >= 0) open.length = index
    }

    /**
     * Tells whether an element draws a text.
     * @param {string} attributes Attribute text.
     * @returns {boolean}
     */
    static #isText(attributes) {
        return (
            SvgTagAttributes.text(attributes, 'data-primitive') === 'text' ||
            /(?:^|\s)pcb-(?:text|label|footprint-text)(?:\s|$)/.test(
                SvgTagAttributes.text(attributes, 'class') || ''
            )
        )
    }

    /**
     * Resolves the area of one shape in the coordinates of the drawing.
     * @param {{ name: string, attributes: string, parent: object | null }} element Shape element.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static #shapeBounds(element) {
        const matrix = PcbRenderedFootprintBoundsResolver.#matrix(element)
        if (!matrix) return null

        return SvgShapeBoundsResolver.resolve(
            element.name,
            element.attributes,
            matrix,
            PcbRenderedFootprintBoundsResolver.#strokeWidth(element)
        )
    }

    /**
     * Resolves the transform of an element with those of all groups around it.
     * @param {{ attributes: string, parent: object | null, matrix?: object | null }} element Element.
     * @returns {{ a: number, b: number, c: number, d: number, e: number, f: number } | null}
     */
    static #matrix(element) {
        if (element.matrix !== undefined) return element.matrix

        const outer = element.parent
            ? PcbRenderedFootprintBoundsResolver.#matrix(element.parent)
            : SvgAffineMatrix.IDENTITY
        const text = SvgTagAttributes.text(element.attributes, 'transform')
        const own = text ? SvgAffineMatrix.parse(text) : null
        element.matrix =
            !text || !outer
                ? outer
                : own && SvgAffineMatrix.multiply(outer, own)

        return element.matrix
    }

    /**
     * Resolves the line width that a shape is drawn with, in its own units.
     * Lines with a fixed width on the screen have none.
     * @param {{ attributes: string, parent: object | null }} element Shape element.
     * @returns {number}
     */
    static #strokeWidth(element) {
        if (
            SvgTagAttributes.text(element.attributes, 'vector-effect') ===
                'non-scaling-stroke' ||
            PcbRenderedFootprintBoundsResolver.#inherited(element, 'stroke') ===
                'none'
        ) {
            return 0
        }
        const width = Number(
            PcbRenderedFootprintBoundsResolver.#inherited(
                element,
                'stroke-width'
            )
        )

        return width > 0 && Number.isFinite(width) ? width : 0
    }

    /**
     * Reads an attribute that groups pass on to their content.
     * @param {{ attributes: string, parent: object | null } | null} element Element.
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    static #inherited(element, name) {
        for (let current = element; current; current = current.parent) {
            const text = SvgTagAttributes.text(current.attributes, name)
            if (text !== null) return text
        }

        return null
    }

    /**
     * Resolves a margin appropriate for rendered SVG footprint bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Raw SVG bounds.
     * @param {{ width: number, height: number } | null} viewBox SVG viewBox.
     * @returns {number}
     */
    static #resolveMarkerMargin(bounds, viewBox) {
        const span = Math.max(
            bounds.maxX - bounds.minX,
            bounds.maxY - bounds.minY
        )
        const viewBoxSpan = viewBox
            ? Math.min(viewBox.width, viewBox.height)
            : span
        const margin = Math.max(span * 0.1, viewBoxSpan * 0.012)

        return Number.isFinite(margin) && margin > 0 ? margin : 1
    }

    /**
     * Expands raw SVG bounds into marker bounds.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Raw SVG bounds.
     * @param {number} margin Marker margin.
     * @returns {{ x: number, y: number, width: number, height: number, rx: number }}
     */
    static #expandMarkerBounds(bounds, margin) {
        const width = bounds.maxX - bounds.minX + margin * 2
        const height = bounds.maxY - bounds.minY + margin * 2

        return {
            x: bounds.minX - margin,
            y: bounds.minY - margin,
            width,
            height,
            rx: Math.min(16, width / 8, height / 8)
        }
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
