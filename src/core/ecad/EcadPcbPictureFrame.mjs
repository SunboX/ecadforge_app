import { PcbAssemblyBoardArtwork } from 'pcb-scene3d-viewer/scene3d'
import { PcbDrawingFrame } from '../PcbDrawingFrame.mjs'
import { EcadRendererService } from './EcadRendererService.mjs'

const MM_PER_MIL = 0.0254
const IDENTITY = [1, 0, 0, 1, 0, 0]
const CIRCUIT_JSON_CLASS = 'pcb-svg--circuitjson'

/**
 * @typedef {[number, number, number, number, number, number]} Matrix Affine matrix in the order of the SVG `matrix()` function.
 */

/**
 * Relates a drawn PCB view to the board of a 3D scene.
 *
 * Every renderer draws in its own unit, counts `y` in its own direction, and
 * turns the bottom over in its own way. The frame leads from there to one
 * picture that covers exactly the board, seen from the top and with the north
 * of the board at its upper edge. The bottom is seen through the board.
 */
export class EcadPcbPictureFrame {
    /**
     * Resolves how to place a drawn view in the picture of a board face.
     * @param {string} markup Markup of `EcadRendererService.renderPcb()`.
     * @param {{ documentModel?: object | object[], sceneDescription?: object, side?: 'top' | 'bottom' }} options Board, its prepared scene and the drawn side.
     * @returns {{ widthMil: number, heightMil: number, matrix: Matrix, textFlip: [1 | -1, 1 | -1] } | null} Size of the picture, the way from the drawing into it and the mirroring that texts need around their own anchor, or `null` without a board.
     */
    static resolve(markup, options = {}) {
        const area = PcbAssemblyBoardArtwork.area(options.sceneDescription)
        if (!area) return null

        const isYUp = area.yAxis === 'up'
        /** @type {Matrix} */
        const toPicture = isYUp
            ? [1, 0, 0, -1, -area.minX, area.maxY]
            : [1, 0, 0, 1, -area.minX, -area.minY]
        const drawing = EcadPcbPictureFrame.#drawing(markup, area, options)
        const back = EcadPcbPictureFrame.#invert(drawing.fromScene)
        if (!back) return null

        const matrix = EcadPcbPictureFrame.#multiply(toPicture, back)

        return {
            widthMil: area.widthMil,
            heightMil: area.heightMil,
            matrix,
            textFlip: drawing.isSeenFromTop
                ? [options.side === 'bottom' ? -1 : 1, matrix[3] < 0 ? -1 : 1]
                : [1, 1]
        }
    }

    /**
     * Resolves how the renderer of a view places the coordinates of the scene.
     * @param {string} markup SVG markup.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number, yAxis: string }} area Board area in scene axes.
     * @param {{ documentModel?: object | object[], side?: 'top' | 'bottom' }} options Board and side.
     * @returns {{ fromScene: Matrix, isSeenFromTop: boolean }}
     */
    static #drawing(markup, area, options) {
        const text = String(markup || '')
        const scaled = (matrix) =>
            EcadPcbPictureFrame.#multiply(
                [MM_PER_MIL, 0, 0, MM_PER_MIL, 0, 0],
                matrix
            )
        const gerberGroup = EcadPcbPictureFrame.#groupTransform(
            text,
            'gerber-coordinate-space'
        )
        if (gerberGroup) {
            return {
                fromScene: EcadPcbPictureFrame.#multiply(
                    gerberGroup,
                    scaled(EcadPcbPictureFrame.#countY(area, 'up'))
                ),
                isSeenFromTop: false
            }
        }

        const kicadGroup = EcadPcbPictureFrame.#groupTransform(
            text,
            'pcb-scene'
        )
        if (kicadGroup) {
            return {
                fromScene: EcadPcbPictureFrame.#multiply(
                    kicadGroup,
                    scaled(EcadPcbPictureFrame.#countY(area, 'down'))
                ),
                isSeenFromTop: false
            }
        }

        // CircuitJSON is drawn from the top on both sides. Boards that count
        // `y` up are turned over for it, and the drawing states around where.
        if (EcadPcbPictureFrame.#rootClass(text).includes(CIRCUIT_JSON_CLASS)) {
            const ySum = PcbDrawingFrame.ySum(text)
            return {
                fromScene:
                    ySum === null
                        ? scaled(IDENTITY)
                        : EcadPcbPictureFrame.#multiply(
                              [1, 0, 0, -1, 0, ySum],
                              scaled(IDENTITY)
                          ),
                isSeenFromTop: true
            }
        }

        // Native models are drawn in mils. The bottom is mirrored in the
        // coordinates of the shapes, so the markup does not tell.
        const direction = EcadPcbPictureFrame.#countY(area, 'down')
        return {
            fromScene:
                options.side === 'bottom'
                    ? EcadPcbPictureFrame.#multiply(
                          [
                              -1,
                              0,
                              0,
                              1,
                              EcadPcbPictureFrame.#mirrorSum(
                                  options.documentModel,
                                  area
                              ),
                              0
                          ],
                          direction
                      )
                    : direction,
            isSeenFromTop: false
        }
    }

    /**
     * Counts `y` in the direction of a drawing. A scene that counts the other
     * way was turned over around the center of the board.
     * @param {{ minY: number, maxY: number, yAxis: string }} area Board area.
     * @param {'up' | 'down'} yAxis Direction in which the drawing counts.
     * @returns {Matrix}
     */
    static #countY(area, yAxis) {
        return area.yAxis === yAxis
            ? IDENTITY
            : [1, 0, 0, -1, 0, area.minY + area.maxY]
    }

    /**
     * Resolves the sum of a coordinate and its mirror image on the bottom of a
     * native model.
     * @param {object | object[] | undefined} documentModel Document model.
     * @param {{ minX: number, maxX: number }} area Board area.
     * @returns {number}
     */
    static #mirrorSum(documentModel, area) {
        const outline =
            EcadRendererService.resolvePcbNativeModel(documentModel)?.pcb
                ?.boardOutline
        const minX = Number(outline?.minX || 0)
        const width = Number(outline?.widthMil || 0)

        return width > 0 ? minX * 2 + width : area.minX + area.maxX
    }

    /**
     * Reads the classes of the outermost SVG element.
     * @param {string} markup SVG markup.
     * @returns {string[]}
     */
    static #rootClass(markup) {
        return (/<svg\b[^>]*?\sclass="([^"]*)"/u.exec(markup)?.[1] || '').split(
            /\s+/u
        )
    }

    /**
     * Reads the transform of the group that holds a whole drawing.
     * @param {string} markup SVG markup.
     * @param {string} className Class of the group.
     * @returns {Matrix | null} Matrix, or `null` without such a group.
     */
    static #groupTransform(markup, className) {
        const tag = new RegExp(
            '<g\\b[^>]*?\\sclass="(?:[^"]*\\s)?' +
                className +
                '(?:\\s[^"]*)?"[^>]*>',
            'u'
        ).exec(markup)?.[0]
        if (!tag) return null

        const list = /\stransform="([^"]*)"/u.exec(tag)?.[1] || ''
        return [...list.matchAll(/([a-z]+)\s*\(([^)]*)\)/giu)].reduce(
            (matrix, [, name, values]) =>
                EcadPcbPictureFrame.#multiply(
                    matrix,
                    EcadPcbPictureFrame.#transform(
                        name,
                        values
                            .split(/[\s,]+/u)
                            .filter(Boolean)
                            .map(Number)
                    )
                ),
            IDENTITY
        )
    }

    /**
     * Resolves the matrix of one SVG transform function.
     * @param {string} name Function name.
     * @param {number[]} values Arguments.
     * @returns {Matrix}
     */
    static #transform(name, values) {
        if (name === 'translate') {
            return [1, 0, 0, 1, values[0] || 0, values[1] || 0]
        }
        if (name === 'scale') {
            return [values[0], 0, 0, values[1] ?? values[0], 0, 0]
        }
        if (name === 'matrix' && values.length === 6) {
            return /** @type {Matrix} */ (values)
        }
        if (name === 'rotate') {
            const angle = ((values[0] || 0) * Math.PI) / 180
            const [x, y] = [values[1] || 0, values[2] || 0]
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
            return [
                cos,
                sin,
                -sin,
                cos,
                x - cos * x + sin * y,
                y - sin * x - cos * y
            ]
        }

        return IDENTITY
    }

    /**
     * Multiplies two matrices. The second one is applied first.
     * @param {Matrix} left Outer matrix.
     * @param {Matrix} right Inner matrix.
     * @returns {Matrix}
     */
    static #multiply(left, right) {
        return [
            left[0] * right[0] + left[2] * right[1],
            left[1] * right[0] + left[3] * right[1],
            left[0] * right[2] + left[2] * right[3],
            left[1] * right[2] + left[3] * right[3],
            left[0] * right[4] + left[2] * right[5] + left[4],
            left[1] * right[4] + left[3] * right[5] + left[5]
        ]
    }

    /**
     * Inverts a matrix.
     * @param {Matrix} matrix Matrix.
     * @returns {Matrix | null} Inverse matrix, or `null` when there is none.
     */
    static #invert([a, b, c, d, e, f]) {
        const determinant = a * d - b * c
        if (!Number.isFinite(determinant) || determinant === 0) return null

        return [
            d / determinant,
            -b / determinant,
            -c / determinant,
            a / determinant,
            (c * f - d * e) / determinant,
            (b * e - a * f) / determinant
        ]
    }
}
