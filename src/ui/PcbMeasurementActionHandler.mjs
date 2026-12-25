import {
    PcbBoundsSelectionModel,
    PcbCandidateSelectionModel
} from 'circuitjson-toolkit/extensions'
import { EcadPcbHiddenParts } from '../core/ecad/EcadPcbHiddenParts.mjs'
import { EcadPcbNetIdentity } from '../core/ecad/EcadPcbNetIdentity.mjs'
import { PcbBoardFrame } from '../core/PcbBoardFrame.mjs'
import { PcbMeasurementSnapshotExporter } from './PcbMeasurementSnapshotExporter.mjs'
import { UiText } from './UiText.mjs'

const MEASUREMENT_FOCUS_PADDING_FACTOR = 1.6

/**
 * Handles completed PCB bounds measurement workflow actions.
 */
export class PcbMeasurementActionHandler {
    /**
     * Handles one completed measurement action.
     * @param {{ action?: string, bounds?: object }} change Action change.
     * @param {{ documentModel?: object, markup?: string, documentRef?: Document | null, drawing?: Element | null, side?: string, hiddenLayers?: string[], hiddenObjects?: string[], downloadBytes?: ((fileName: string, bytes: Uint8Array, contentType: string) => void) | null, focusBounds?: ((bounds: { x: number, y: number, width: number, height: number }, options?: { paddingFactor?: number }) => void) | null, showStatus?: ((message: string, status?: string) => void) | null, translate?: ((key: string) => string) | null, emitCandidates?: ((point: object, candidates: object[], selectedCandidate: object | null, source: string) => void) | null, emitComponent?: ((candidate: object | null) => void) | null, emitNet?: ((candidate: object | null) => void) | null }} [options] Action dependencies.
     * @returns {boolean}
     */
    static handle(change, options = {}) {
        const action = String(change?.action || '')
        const bounds = PcbBoundsSelectionModel.normalizeBounds(change?.bounds)
        if (!action || !bounds) return false

        if (action === 'zoom') {
            options.focusBounds?.(
                PcbBoardFrame.resolve(
                    options.drawing || options.markup,
                    options.documentModel
                ).boundsToDrawing(bounds),
                { paddingFactor: MEASUREMENT_FOCUS_PADDING_FACTOR }
            )
            return true
        }

        if (action === 'select') {
            PcbMeasurementActionHandler.#selectBounds(bounds, options)
            return true
        }

        if (action === 'export-svg' || action === 'export-png') {
            void PcbMeasurementActionHandler.#exportBounds(
                action === 'export-png' ? 'PNG' : 'SVG',
                bounds,
                options
            )
            return true
        }

        return false
    }

    /**
     * Saves the measured area as a file and tells the user when that fails.
     * @param {'PNG' | 'SVG'} format File format.
     * @param {object} bounds Normalized board-space bounds.
     * @param {object} options Action dependencies.
     * @returns {Promise<void>}
     */
    static async #exportBounds(format, bounds, options) {
        const request = {
            documentRef: options.documentRef || null,
            documentModel: options.documentModel || null,
            drawing: options.drawing || null,
            markup: options.markup || '',
            bounds,
            fileBase: PcbMeasurementSnapshotExporter.fileBase(
                options.documentModel
            ),
            downloadBytes: options.downloadBytes
        }
        let isSaved = false
        try {
            isSaved =
                format === 'PNG'
                    ? await PcbMeasurementSnapshotExporter.exportPng(request)
                    : PcbMeasurementSnapshotExporter.exportSvg(request)
        } catch (error) {
            // The cause helps developers, the message below helps users.
            console.error(error)
        }
        if (isSaved) return

        options.showStatus?.(
            UiText.format(
                UiText.createTranslator(options.translate),
                'export.measuredAreaFailed',
                { format }
            ),
            'error'
        )
    }

    /**
     * Selects candidate data contained by measured bounds.
     * @param {object} bounds Normalized board-space bounds.
     * @param {object} options Action dependencies.
     * @returns {void}
     */
    static #selectBounds(bounds, options) {
        const selection = PcbBoundsSelectionModel.resolve(
            options.documentModel,
            bounds,
            {
                side: options.side,
                hiddenLayers: options.hiddenLayers,
                hiddenObjects: options.hiddenObjects
            }
        )
        const candidates = EcadPcbNetIdentity.withRawNetNames(
            options.documentModel,
            EcadPcbHiddenParts.withoutHidden(
                options.documentModel,
                selection.candidates,
                options.hiddenObjects
            )
        )
        options.emitCandidates?.(
            selection.point ||
                PcbMeasurementActionHandler.#boundsCenter(bounds),
            candidates,
            PcbCandidateSelectionModel.selectedCandidate(candidates),
            'bounds'
        )
        options.emitComponent?.(
            PcbCandidateSelectionModel.componentCandidate(candidates)
        )
        options.emitNet?.(PcbCandidateSelectionModel.netCandidate(candidates))
    }

    /**
     * Resolves the center of normalized bounds.
     * @param {object} bounds Normalized bounds.
     * @returns {{ x: number, y: number }}
     */
    static #boundsCenter(bounds) {
        return {
            x: (Number(bounds.minX) + Number(bounds.maxX)) / 2,
            y: (Number(bounds.minY) + Number(bounds.maxY)) / 2
        }
    }
}
