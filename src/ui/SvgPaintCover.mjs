import { SvgMarkupScanner } from '../core/SvgMarkupScanner.mjs'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

/** Levels of groups below a drawing that are looked at. */
const GROUP_LEVELS = 3

/**
 * Keeps the browser from painting a drawing in thousands of layers. Chromium
 * paints each element with a transform of its own as a separate piece. Pieces
 * far from everything painted before become separate layers, and each further
 * piece is compared with all of them, which can take seconds for every
 * redraw. An invisible shape that covers the whole drawing and is painted
 * first takes in all pieces behind it.
 */
export class SvgPaintCover {
    /** Class of the covering shapes. */
    static CLASS_NAME = 'svg-paint-cover'

    /**
     * Covers all groups of a mounted drawing that hold elements with a
     * transform of their own. Each group needs a shape, because groups with an
     * opacity are painted for themselves.
     * @param {any} svgNode Mounted drawing.
     * @returns {void}
     */
    static addTo(svgNode) {
        const area = SvgPaintCover.areaOf(svgNode)
        if (!area) return

        let groups = SvgPaintCover.#groupsOf(svgNode)
        for (let level = 1; groups.length && level <= GROUP_LEVELS; level++) {
            const inner = []
            for (const group of groups) {
                // The next level is read before the shape becomes a child.
                for (const child of SvgPaintCover.#groupsOf(group)) {
                    inner.push(child)
                }
                if (SvgPaintCover.#holdsMovedParts(group)) {
                    group.insertBefore(
                        SvgPaintCover.#createShape(svgNode, area),
                        group.firstChild
                    )
                }
            }
            groups = inner
        }
    }

    /**
     * Returns the area to cover: the whole drawing with a wide margin, since
     * notes and parts may lie beside it. The view box tells it only as long as
     * nobody has zoomed.
     * @param {any} svgNode Mounted drawing.
     * @returns {{ x: number, y: number, width: number, height: number } | null}
     */
    static areaOf(svgNode) {
        const box = String(svgNode?.getAttribute?.('viewBox') || '')
            .trim()
            .split(/[\s,]+/)
            .map(Number)
        if (box.length !== 4 || !box.every(Number.isFinite)) return null

        const [x, y, width, height] = box
        return {
            x: x - width,
            y: y - height,
            width: width * 3,
            height: height * 3
        }
    }

    /**
     * Removes the covering shapes from the markup of a mounted drawing.
     * @param {string} markup Markup of the drawing.
     * @returns {string}
     */
    static removeFrom(markup) {
        const attribute = 'class="' + SvgPaintCover.CLASS_NAME + '"'
        return SvgMarkupScanner.removeElements(markup, 'rect', (tag) =>
            tag.includes(attribute)
        )
    }

    /**
     * Returns the groups directly below an element that are not moved
     * themselves. A moved group is a part of the drawing.
     * @param {any} parent Drawing or group.
     * @returns {any[]}
     */
    static #groupsOf(parent) {
        const groups = []
        for (
            let node = parent.firstElementChild;
            node;
            node = node.nextElementSibling
        ) {
            if (node.localName === 'g' && !node.hasAttribute('transform')) {
                groups.push(node)
            }
        }
        return groups
    }

    /**
     * Tells whether a group directly holds elements with their own transform.
     * @param {any} group Group.
     * @returns {boolean}
     */
    static #holdsMovedParts(group) {
        for (
            let node = group.firstElementChild;
            node;
            node = node.nextElementSibling
        ) {
            if (node.hasAttribute('transform')) return true
        }
        return false
    }

    /**
     * Creates one invisible shape that no click meets. Rules of the page for
     * shapes in a drawing must not make it visible.
     * @param {any} svgNode Mounted drawing.
     * @param {{ x: number, y: number, width: number, height: number }} area Covered area.
     * @returns {any}
     */
    static #createShape(svgNode, area) {
        const shape = svgNode.ownerDocument.createElementNS(
            SVG_NAMESPACE,
            'rect'
        )
        shape.setAttribute('class', SvgPaintCover.CLASS_NAME)
        for (const [name, value] of Object.entries(area)) {
            shape.setAttribute(name, String(value))
        }
        shape.setAttribute('aria-hidden', 'true')
        shape.setAttribute(
            'style',
            'fill:#000;fill-opacity:0;stroke:none;pointer-events:none'
        )
        return shape
    }
}
