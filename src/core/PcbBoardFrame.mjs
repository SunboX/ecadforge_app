import { EcadRendererService } from './ecad/EcadRendererService.mjs'
import { PcbDrawingFrame } from './PcbDrawingFrame.mjs'
import { SvgTransformMatrix } from './SvgTransformMatrix.mjs'

const MIL_PER_MM = 1000 / 25.4

// Renderers that turn a whole drawing over do it with one of these groups.
const SCENE_GROUPS = ['gerber-coordinate-space', 'pcb-scene']
const SCENE_GROUP_SELECTOR = SCENE_GROUPS.map((name) => 'g.' + name).join(', ')

/**
 * Relates a PCB drawing to the board model that all formats share. The model
 * counts in millimeters and does not depend on the shown side. Every renderer
 * draws in its own unit and turns the board over in its own way.
 */
export class PcbBoardFrame {
    /** @type {{ scaleX: number, scaleY: number, x: number, y: number }} */
    #placement

    /**
     * @param {{ scaleX: number, scaleY: number, x: number, y: number }} placement Way from the board to the drawing.
     */
    constructor(placement) {
        this.#placement = placement
    }

    /**
     * Resolves the frame of one drawing.
     * @param {string | Element | null | undefined} drawing SVG markup or SVG node.
     * @param {object | object[] | null} [documentModel] Document of the drawing.
     * @returns {PcbBoardFrame}
     */
    static resolve(drawing, documentModel = null) {
        const ySum = PcbDrawingFrame.ySum(drawing)
        if (ySum !== null) {
            return new PcbBoardFrame({ scaleX: 1, scaleY: -1, x: 0, y: ySum })
        }

        const classes = PcbBoardFrame.#rootClasses(drawing)
        if (!classes.includes('pcb-svg--altium')) {
            const [scaleX, , , scaleY, x, y] =
                PcbBoardFrame.#sceneTransform(drawing)
            return new PcbBoardFrame({ scaleX, scaleY, x, y })
        }

        // Native Altium models are drawn in mils. The bottom is mirrored in
        // the coordinates of the shapes, so the drawing does not tell.
        const mirrorSum = classes.includes('pcb-svg--bottom')
            ? PcbBoardFrame.#mirrorSum(documentModel)
            : null
        return new PcbBoardFrame({
            scaleX: mirrorSum === null ? MIL_PER_MM : -MIL_PER_MM,
            scaleY: MIL_PER_MM,
            x: mirrorSum ?? 0,
            y: 0
        })
    }

    /**
     * Returns how many units of the drawing one millimeter takes.
     * @returns {number}
     */
    get unitsPerMm() {
        return Math.abs(this.#placement.scaleX)
    }

    /**
     * Converts a board point to the drawing.
     * @param {{ x: number, y: number }} point Board point in millimeters.
     * @returns {{ x: number, y: number }}
     */
    toDrawing(point) {
        const { scaleX, scaleY, x, y } = this.#placement
        return { x: point.x * scaleX + x, y: point.y * scaleY + y }
    }

    /**
     * Converts a drawn point to the board.
     * @param {{ x: number, y: number }} point Point of the drawing.
     * @returns {{ x: number, y: number }} Board point in millimeters.
     */
    toBoard(point) {
        const { scaleX, scaleY, x, y } = this.#placement
        return { x: (point.x - x) / scaleX, y: (point.y - y) / scaleY }
    }

    /**
     * Converts a drawn point to the board, in the unit of the drawing. The
     * selectable objects of a board are listed in this unit.
     * @param {{ x: number, y: number }} point Point of the drawing.
     * @returns {{ x: number, y: number }} Board point.
     */
    toBoardUnits(point) {
        const { x, y } = this.toBoard(point)

        return { x: x * this.unitsPerMm, y: y * this.unitsPerMm }
    }

    /**
     * Converts board bounds to the drawing.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bounds Board bounds in millimeters.
     * @returns {{ x: number, y: number, width: number, height: number }} Drawn bounds with their lowest corner.
     */
    boundsToDrawing(bounds) {
        const start = this.toDrawing({ x: bounds.minX, y: bounds.minY })
        const end = this.toDrawing({ x: bounds.maxX, y: bounds.maxY })

        return {
            x: Math.min(start.x, end.x),
            y: Math.min(start.y, end.y),
            width: Math.abs(end.x - start.x),
            height: Math.abs(end.y - start.y)
        }
    }

    /**
     * Converts drawn bounds to the board.
     * @param {{ x: number, y: number, width: number, height: number }} bounds Drawn bounds with their lowest corner.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number }} Board bounds in millimeters.
     */
    boundsToBoard(bounds) {
        const start = this.toBoard(bounds)
        const end = this.toBoard({
            x: bounds.x + bounds.width,
            y: bounds.y + bounds.height
        })

        return {
            minX: Math.min(start.x, end.x),
            minY: Math.min(start.y, end.y),
            maxX: Math.max(start.x, end.x),
            maxY: Math.max(start.y, end.y)
        }
    }

    /**
     * Tells whether another drawing shows the board at the same place.
     * @param {PcbBoardFrame} frame Frame of the other drawing.
     * @returns {boolean}
     */
    equals(frame) {
        const placement = frame.#placement

        return Object.keys(placement).every(
            (key) => placement[key] === this.#placement[key]
        )
    }

    /**
     * Reads the transform of the group that turns a whole drawing over.
     * @param {string | Element | null | undefined} drawing SVG markup or SVG node.
     * @returns {import('./SvgTransformMatrix.mjs').Matrix} Matrix, or the identity for a drawing in board coordinates.
     */
    static #sceneTransform(drawing) {
        if (typeof drawing !== 'string') {
            // One query for all groups ends at the first shapes of a drawing.
            // A query that finds nothing would walk through all of them, with
            // every move of the pointer.
            return SvgTransformMatrix.parse(
                drawing
                    ?.querySelector?.(SCENE_GROUP_SELECTOR)
                    ?.getAttribute('transform')
            )
        }

        for (const className of SCENE_GROUPS) {
            const matrix = SvgTransformMatrix.ofGroup(drawing, className)
            if (matrix) return matrix
        }

        return SvgTransformMatrix.IDENTITY
    }

    /**
     * Reads the classes of a drawing.
     * @param {string | Element | null | undefined} drawing SVG markup or SVG node.
     * @returns {string[]}
     */
    static #rootClasses(drawing) {
        const value =
            typeof drawing === 'string'
                ? /<svg\b[^>]*?\sclass="([^"]*)"/u.exec(drawing)?.[1]
                : drawing?.getAttribute?.('class')

        return String(value || '').split(/\s+/u)
    }

    /**
     * Resolves the sum of an `x` in mils and its mirror image on the bottom of
     * a native Altium drawing, which is turned over around its outline.
     * @param {object | object[] | null} documentModel Document model.
     * @returns {number | null} Sum, or `null` for a board without an outline, which is not turned over.
     */
    static #mirrorSum(documentModel) {
        const outline =
            EcadRendererService.resolvePcbNativeModel(documentModel)?.pcb
                ?.boardOutline

        return outline
            ? Number(outline.minX || 0) * 2 + Number(outline.widthMil || 0)
            : null
    }
}
