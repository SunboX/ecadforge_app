import { SvgMarkupScanner } from '../core/SvgMarkupScanner.mjs'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const CLASS_NAME = 'pcb-net-spotlight'
const GLOW_CLASS_NAME = CLASS_NAME + '__glow'

/**
 * Lifts the copper of a chosen net out of a mounted board drawing. A net may run
 * on the far side, below areas, parts, and texts, where a color alone is hard
 * to see. So a veil dims the board, and copies of the shapes lie on top of it.
 * The drawing itself stays as it is, which keeps large boards fast.
 */
export class PcbNetSpotlight {
    /**
     * Shows a net above the drawing instead of the one before.
     * @param {any} svgNode Mounted drawing.
     * @param {Element[]} shapes Shapes of the net in the order of the drawing.
     * @param {{ x: number, y: number, width: number, height: number } | null} area Area to dim.
     * @param {Element | null} next Element of the drawing that lies above the net.
     * @returns {void}
     */
    static show(svgNode, shapes, area, next) {
        PcbNetSpotlight.clear(svgNode)
        if (!shapes.length || !area) return

        const create = (name, className) => {
            const node = svgNode.ownerDocument.createElementNS(
                SVG_NAMESPACE,
                name
            )
            node.setAttribute('class', className)
            return node
        }
        const veil = create('rect', CLASS_NAME + '__veil')
        for (const [name, value] of Object.entries(area)) {
            veil.setAttribute(name, String(value))
        }
        const copper = create('g', CLASS_NAME + '__copper')
        PcbNetSpotlight.#copyInto(copper, svgNode, shapes)
        const glow = copper.cloneNode(true)
        glow.setAttribute('class', GLOW_CLASS_NAME)

        const spotlight = create('g', CLASS_NAME)
        spotlight.setAttribute('aria-hidden', 'true')
        spotlight.append(veil, glow, copper)
        svgNode.insertBefore(spotlight, next)
    }

    /**
     * Shows the drawing without a chosen net.
     * @param {any} svgNode Mounted drawing.
     * @returns {void}
     */
    static clear(svgNode) {
        svgNode.querySelector?.('.' + CLASS_NAME)?.remove()
    }

    /**
     * Removes the glow from the markup of a mounted drawing. Its width belongs
     * to the screen, and many programs would read it as one of the board.
     * @param {string} markup Markup of the drawing.
     * @returns {string}
     */
    static removeGlowFrom(markup) {
        const attribute = 'class="' + GLOW_CLASS_NAME + '"'
        return SvgMarkupScanner.removeElements(markup, 'g', (tag) =>
            tag.includes(attribute)
        )
    }

    /**
     * Copies shapes together with the groups that hold them. The groups may move
     * the shapes, and the rules for hidden layers and objects refer to them.
     * @param {Element} target Group for the copies.
     * @param {Element} svgNode Mounted drawing.
     * @param {Element[]} shapes Shapes of the net.
     * @returns {void}
     */
    static #copyInto(target, svgNode, shapes) {
        const chosen = new Set(shapes)
        const copies = new Map([[svgNode, target]])
        const copyOf = (group) => {
            // A shape in another one comes along with its copy.
            if (!group || chosen.has(group)) return null
            if (copies.has(group)) return copies.get(group)

            const parent = copyOf(group.parentNode)
            const copy = parent && group.cloneNode(false)
            parent?.append(copy)
            copies.set(group, copy)
            return copy
        }
        for (const shape of shapes) {
            copyOf(shape.parentNode)?.append(shape.cloneNode(true))
        }
        // An id must stay unique in the page.
        for (const node of target.querySelectorAll('[id]')) {
            node.removeAttribute('id')
        }
    }
}
