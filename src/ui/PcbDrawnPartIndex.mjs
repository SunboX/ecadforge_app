import { SvgShapeBoundsResolver } from './SvgShapeBoundsResolver.mjs'
import { SvgTagAttributes } from './SvgTagAttributes.mjs'

/**
 * One element of a drawing with the elements around it.
 * @typedef {{ name: string, attributes: string, parent: DrawnElement | null, marks: string[], isMarked: boolean }} DrawnElement
 */

const TAG_PATTERN = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g
/** Attributes by which the renderers mark elements of a part. */
const MARK_PATTERN = / (data-(?:component(?:-index)?|footprint-id))="([^"]*)"/g
/** Beginning of a footprint id that names the part. */
const NAMED_ID = 'footprint:'
/** Elements whose content is not drawn where it stands. */
const UNDRAWN = new Set([
    'clippath',
    'defs',
    'marker',
    'mask',
    'pattern',
    'symbol'
])

/**
 * Finds the shapes of single parts in a drawing. Drawings of large boards have
 * tens of thousands of elements, so they are read once for all parts.
 */
export class PcbDrawnPartIndex {
    /** @type {Map<string, DrawnElement[]>} */
    #shapes = new Map()

    /**
     * @param {string} markup Renderer-owned SVG markup.
     */
    constructor(markup) {
        /** @type {DrawnElement[]} */
        const open = []
        for (const [, slash, rawName, attributes] of String(markup).matchAll(
            TAG_PATTERN
        )) {
            const name = rawName.toLowerCase()
            if (slash) {
                PcbDrawnPartIndex.#close(open, name)
                continue
            }

            const isEmpty = attributes.endsWith('/')
            const parent = open.at(-1) || null
            const marks = PcbDrawnPartIndex.#elementMarks(attributes)
            const isMarked = marks.length > 0 || Boolean(parent?.isMarked)
            if (isEmpty && !isMarked) continue

            const element = { name, attributes, parent, marks, isMarked }
            if (isMarked && SvgShapeBoundsResolver.isShape(name)) {
                this.#add(element)
            }
            if (!isEmpty) open.push(element)
        }
    }

    /**
     * Returns the shapes of a part, whatever groups they lie in. Shapes in a
     * marked group belong to the part like marked shapes. Texts do not count,
     * since references may lie far beside their part.
     * @param {{ key: string, isShared: boolean, footprintId: string, componentIndex: number | null }} part Selected part as the drawing marks it.
     * @returns {DrawnElement[]}
     */
    shapes(part) {
        const marks = PcbDrawnPartIndex.#partMarks(part)
        const shapes = new Set(
            marks.flatMap((mark) => this.#shapes.get(mark) || [])
        )

        return [...shapes].filter((shape) =>
            PcbDrawnPartIndex.#isDrawn(shape, marks)
        )
    }

    /**
     * Adds a shape under the marks of all elements that it lies in.
     * @param {DrawnElement} shape Shape.
     * @returns {void}
     */
    #add(shape) {
        for (let element = shape; element; element = element.parent) {
            for (const mark of element.marks) {
                const shapes = this.#shapes.get(mark)
                if (!shapes) this.#shapes.set(mark, [shape])
                else if (shapes.at(-1) !== shape) shapes.push(shape)
            }
        }
    }

    /**
     * Tells whether a shape shows a part and not one of its texts.
     * @param {DrawnElement} shape Shape.
     * @param {string[]} marks Marks of the part.
     * @returns {boolean}
     */
    static #isDrawn(shape, marks) {
        const elements = []
        for (let element = shape; element; element = element.parent) {
            elements.unshift(element)
        }

        let isOwned = false
        for (const { name, attributes, marks: own } of elements) {
            isOwned ||= own.some((mark) => marks.includes(mark))
            if (
                UNDRAWN.has(name) ||
                (isOwned && PcbDrawnPartIndex.#isText(attributes))
            ) {
                return false
            }
        }
        return isOwned
    }

    /**
     * Lists the marks of one part. Elements of parts with a shared reference
     * are told apart by the ids of the native model.
     * @param {{ key: string, isShared: boolean, footprintId: string, componentIndex: number | null }} part Selected part.
     * @returns {string[]}
     */
    static #partMarks(part) {
        const marks = part.isShared
            ? [
                  part.footprintId &&
                      PcbDrawnPartIndex.#mark(
                          'data-footprint-id',
                          PcbDrawnPartIndex.#escape(part.footprintId)
                      ),
                  part.componentIndex !== null &&
                      PcbDrawnPartIndex.#mark(
                          'data-component-index',
                          String(part.componentIndex)
                      )
              ].filter(Boolean)
            : []
        const key = PcbDrawnPartIndex.#escape(part.key)

        return marks.length
            ? marks
            : [
                  PcbDrawnPartIndex.#mark(
                      'data-footprint-id',
                      NAMED_ID + key + ':',
                      true
                  ),
                  PcbDrawnPartIndex.#mark('data-component', key)
              ]
    }

    /**
     * Lists the marks that an element holds itself.
     * @param {string} attributes Attribute text of the element.
     * @returns {string[]}
     */
    static #elementMarks(attributes) {
        const marks = []
        if (!attributes.includes(' data-')) return marks

        for (const [, name, value] of attributes.matchAll(MARK_PATTERN)) {
            marks.push(PcbDrawnPartIndex.#mark(name, value))
            if (name !== 'data-footprint-id' || !value.startsWith(NAMED_ID)) {
                continue
            }
            // References may contain colons themselves.
            let end = value.indexOf(':', NAMED_ID.length)
            while (end >= 0) {
                marks.push(
                    PcbDrawnPartIndex.#mark(name, value.slice(0, end + 1), true)
                )
                end = value.indexOf(':', end + 1)
            }
        }
        return marks
    }

    /**
     * Joins the name and the value of a mark.
     * @param {string} name Attribute name.
     * @param {string} value Escaped value or its beginning.
     * @param {boolean} [isBeginning] Whether the value goes on.
     * @returns {string}
     */
    static #mark(name, value, isBeginning = false) {
        return name + (isBeginning ? '^' : '=') + value
    }

    /**
     * Closes the innermost open element of a name and all elements in it.
     * @param {DrawnElement[]} open Open elements.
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
     * Escapes a value like the renderers.
     * @param {string} value Raw text.
     * @returns {string}
     */
    static #escape(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
