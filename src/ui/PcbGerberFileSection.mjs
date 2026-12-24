import { PcbBoardFrame } from '../core/PcbBoardFrame.mjs'
import { SvgViewBoxParser } from './SvgViewBoxParser.mjs'

/**
 * Fits the drawings of single Gerber files to the drawing of their board. The
 * renderer fits every drawing to its own shapes, so a few pads would fill the
 * whole view otherwise.
 */
export class PcbGerberFileSection {
    /**
     * Widens the section of a drawing by that of the whole board, so that all
     * files show up in one size and at one place.
     * @param {string} markup Drawing of single files.
     * @param {string} boardMarkup Drawing of the whole board from the same side.
     * @returns {string}
     */
    static widen(markup, boardMarkup) {
        const own = PcbGerberFileSection.#boardBounds(markup)
        const board = PcbGerberFileSection.#boardBounds(boardMarkup)
        if (!own || !board) return markup

        const { x, y, width, height } = PcbBoardFrame.resolve(
            markup
        ).boundsToDrawing({
            minX: Math.min(own.minX, board.minX),
            minY: Math.min(own.minY, board.minY),
            maxX: Math.max(own.maxX, board.maxX),
            maxY: Math.max(own.maxY, board.maxY)
        })
        const viewBox = [x, y, width, height]
            .map((value) => Number(value.toFixed(6)))
            .join(' ')

        return markup.replace(
            /(<svg\b[^>]*\sviewBox=")[^"]*/u,
            (_match, tag) => tag + viewBox
        )
    }

    /**
     * Resolves the part of the board that a drawing shows.
     * @param {string} markup Drawing.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number } | null}
     */
    static #boardBounds(markup) {
        const viewBox = SvgViewBoxParser.parse(
            /<svg\b[^>]*\sviewBox="([^"]*)"/u.exec(markup)?.[1]
        )

        return (
            viewBox &&
            PcbBoardFrame.resolve(markup).boundsToBoard({
                x: viewBox.minX,
                y: viewBox.minY,
                width: viewBox.width,
                height: viewBox.height
            })
        )
    }
}
