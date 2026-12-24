import { PcbBoardFrame } from '../core/PcbBoardFrame.mjs'
import { PcbLayerVisibilityModel } from '../core/PcbLayerVisibilityModel.mjs'
import { SvgViewBoxParser } from './SvgViewBoxParser.mjs'

const PRESERVED_VIEWPORT_KEY = '__ecadForgePreservedPcbViewport'

/** @typedef {{ viewBox: string, isWhole: boolean, frame: PcbBoardFrame }} PcbViewportSection Shown section and the frame of its drawing. */

/**
 * Preserves PCB pan and zoom while fitted content bounds remain compatible.
 * The drawings of one board can lie in different frames, as those of single
 * Gerber files do. So a section keeps its place on the board.
 */
export class PcbViewportPreservation {
    /**
     * Resolves the drawing-layer visibility identity that controls fitted bounds.
     * @param {object} documentModel PCB document.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @returns {string}
     */
    static boundsKey(documentModel, hiddenLayers) {
        const hidden = new Set((hiddenLayers || []).map(String))
        return PcbLayerVisibilityModel.resolveMechanicalDrawingLayerKeys(
            documentModel
        )
            .filter((layerKey) => hidden.has(layerKey))
            .sort()
            .join('|')
    }

    /**
     * Captures the active section and its compatibility identity.
     * @param {object} contentNode PCB content mount.
     * @param {{ documentModel: object, side: string, selectedComponentKey: string, boundsKey: string, defaultViewBox?: string }} context View context, with the viewBox that fits the whole drawing.
     * @returns {void}
     */
    static capture(contentNode, context) {
        const section = PcbViewportPreservation.section(contentNode, context)
        if (!section) return
        contentNode[PRESERVED_VIEWPORT_KEY] = { ...context, section }
    }

    /**
     * Restores a compatible captured section.
     * @param {object} contentNode PCB content mount.
     * @param {{ documentModel: object, side: string, boundsKey: string }} context Current view context.
     * @returns {{ restored: boolean, selectedComponentKey: string }}
     */
    static restore(contentNode, context) {
        const preserved = contentNode[PRESERVED_VIEWPORT_KEY]
        delete contentNode[PRESERVED_VIEWPORT_KEY]
        if (
            !preserved ||
            preserved.documentModel !== context.documentModel ||
            preserved.side !== context.side ||
            preserved.boundsKey !== context.boundsKey
        ) {
            return { restored: false, selectedComponentKey: '' }
        }
        return {
            restored: PcbViewportPreservation.show(
                contentNode,
                preserved.section,
                context.documentModel
            ),
            selectedComponentKey: String(preserved.selectedComponentKey || '')
        }
    }

    /**
     * Reads the active PCB SVG viewBox.
     * @param {object} contentNode PCB content mount.
     * @returns {string}
     */
    static read(contentNode) {
        const svgNode = contentNode?.querySelector?.('.pcb-svg')
        return String(svgNode?.getAttribute?.('viewBox') || '')
    }

    /**
     * Reads the section that the active PCB SVG shows.
     * @param {object} contentNode PCB content mount.
     * @param {{ documentModel: object, defaultViewBox?: string }} drawing Shown document and the viewBox that fits its whole drawing.
     * @returns {PcbViewportSection | null}
     */
    static section(contentNode, { documentModel, defaultViewBox = '' }) {
        const viewBox = PcbViewportPreservation.read(contentNode)
        if (!viewBox) return null

        return {
            viewBox,
            isWhole: PcbViewportPreservation.#isSameViewBox(
                viewBox,
                defaultViewBox
            ),
            frame: PcbViewportPreservation.#frame(contentNode, documentModel)
        }
    }

    /**
     * Shows a section of the board in the active PCB SVG, which can be another
     * drawing by now. The whole of one drawing becomes the whole of the other.
     * @param {object} contentNode PCB content mount.
     * @param {PcbViewportSection | null} section Section that was shown before.
     * @param {object} documentModel PCB document.
     * @returns {boolean} False when there is no section to show.
     */
    static show(contentNode, section, documentModel) {
        if (!section) return false
        if (section.isWhole) return true

        const svgNode = contentNode?.querySelector?.('.pcb-svg')
        if (typeof svgNode?.setAttribute !== 'function') return false
        svgNode.setAttribute(
            'viewBox',
            PcbViewportPreservation.#viewBoxIn(
                PcbViewportPreservation.#frame(contentNode, documentModel),
                section
            )
        )
        return true
    }

    /**
     * Carries a section over to the frame of another drawing.
     * @param {PcbBoardFrame} frame Frame of the other drawing.
     * @param {PcbViewportSection} section Section that was shown before.
     * @returns {string} SVG viewBox value.
     */
    static #viewBoxIn(frame, section) {
        const viewBox = SvgViewBoxParser.parse(section.viewBox)
        // The digits stay as they are where nothing has to be converted.
        if (!viewBox || frame.equals(section.frame)) return section.viewBox

        const { x, y, width, height } = frame.boundsToDrawing(
            section.frame.boundsToBoard({
                x: viewBox.minX,
                y: viewBox.minY,
                width: viewBox.width,
                height: viewBox.height
            })
        )
        return [x, y, width, height]
            .map((value) => Number(value.toFixed(6)))
            .join(' ')
    }

    /**
     * Resolves the frame of the active PCB SVG.
     * @param {object} contentNode PCB content mount.
     * @param {object} documentModel PCB document.
     * @returns {PcbBoardFrame}
     */
    static #frame(contentNode, documentModel) {
        return PcbBoardFrame.resolve(
            contentNode.querySelector('.pcb-svg'),
            documentModel
        )
    }

    /**
     * Compares two viewBox values by their numbers.
     * @param {string} left First value.
     * @param {string} right Second value.
     * @returns {boolean}
     */
    static #isSameViewBox(left, right) {
        const first = SvgViewBoxParser.parse(left)
        const second = SvgViewBoxParser.parse(right)

        return (
            Boolean(first && second) &&
            Object.keys(first).every((key) => first[key] === second[key])
        )
    }
}
