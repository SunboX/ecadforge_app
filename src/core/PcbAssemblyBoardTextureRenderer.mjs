import { EcadPcbPictureFrame } from './ecad/EcadPcbPictureFrame.mjs'
import { EcadRendererService } from './ecad/EcadRendererService.mjs'
import { PcbBoardArtworkMarkup } from './PcbBoardArtworkMarkup.mjs'
import { PcbBoardArtworkRasterizer } from './PcbBoardArtworkRasterizer.mjs'
import { PcbBoardArtworkStyles } from './PcbBoardArtworkStyles.mjs'

const DEFAULT_RESOLUTION = 2048
const MIN_RESOLUTION = 64
const MAX_RESOLUTION = 4096

/**
 * Renders the pictures of both board faces for GLTF and GLB files.
 *
 * GLTF knows PNG and JPEG only, so a face without a PNG picture stays plain.
 */
export class PcbAssemblyBoardTextureRenderer {
    /**
     * Tells whether the runtime can draw pictures.
     * @returns {boolean}
     */
    static isAvailable() {
        return PcbBoardArtworkRasterizer.isAvailable()
    }

    /**
     * Renders the pictures of both board faces.
     * @param {object | object[]} documentModel Document model.
     * @param {{ sceneDescription?: object, renderer?: { renderPcb?: (documentModel: object | object[], options?: object) => string }, resolution?: number, showNotes?: boolean, svgToPng?: (markup: string, options: { side: string, width: number, height: number, background: string }) => string | Uint8Array | Promise<string | Uint8Array> }} [options] Render options. `resolution` is the longer edge in pixels.
     * @returns {Promise<{ top?: string, bottom?: string } | null>} PNG data URIs.
     */
    static async render(documentModel, options = {}) {
        const pictures = {}
        for (const side of ['top', 'bottom']) {
            const picture = await PcbAssemblyBoardTextureRenderer.#renderSide(
                documentModel,
                side,
                options
            )
            if (picture) pictures[side] = picture
        }

        return Object.keys(pictures).length ? pictures : null
    }

    /**
     * Renders the picture of one board face.
     * @param {object | object[]} documentModel Document model.
     * @param {'top' | 'bottom'} side Board side.
     * @param {object} options Render options.
     * @returns {Promise<string>} PNG data URI, empty when the runtime cannot draw it.
     */
    static async #renderSide(documentModel, side, options) {
        const draw =
            options.svgToPng ||
            (PcbBoardArtworkRasterizer.isAvailable()
                ? PcbBoardArtworkRasterizer.draw
                : null)
        if (!draw) return ''

        try {
            const showNotes = options.showNotes === true
            const markup = (options.renderer || EcadRendererService).renderPcb(
                documentModel,
                { side, showNotes }
            )
            const frame = EcadPcbPictureFrame.resolve(markup, {
                documentModel,
                sceneDescription: options.sceneDescription,
                side
            })
            if (!frame) return ''

            const size = PcbAssemblyBoardTextureRenderer.#pixelSize(
                frame,
                options.resolution
            )
            const boardColor = PcbBoardArtworkStyles.boardColor(
                options.sceneDescription
            )
            const picture = PcbBoardArtworkMarkup.compose(markup, frame, {
                ...size,
                css: PcbBoardArtworkStyles.render(globalThis.document, {
                    showNotes,
                    boardColor,
                    coveredCopper: PcbBoardArtworkStyles.coveredCopper(
                        options.sceneDescription
                    )
                })
            })
            if (!picture) return ''

            return PcbAssemblyBoardTextureRenderer.#pngDataUri(
                await draw(picture, {
                    side,
                    ...size,
                    background: boardColor
                })
            )
        } catch {
            // The board itself is worth more than its picture.
            return ''
        }
    }

    /**
     * Resolves the pixel size of a picture in the shape of the board.
     * @param {{ widthMil: number, heightMil: number }} frame Size of the board.
     * @param {number | undefined} resolution Longer edge in pixels.
     * @returns {{ width: number, height: number }}
     */
    static #pixelSize(frame, resolution) {
        const requested = Math.round(Number(resolution))
        const longEdge = Math.min(
            Math.max(
                requested > 0 ? requested : DEFAULT_RESOLUTION,
                MIN_RESOLUTION
            ),
            MAX_RESOLUTION
        )
        const scale = longEdge / Math.max(frame.widthMil, frame.heightMil)

        return {
            width: Math.max(1, Math.round(frame.widthMil * scale)),
            height: Math.max(1, Math.round(frame.heightMil * scale))
        }
    }

    /**
     * Normalizes a drawn picture to a PNG data URI.
     * @param {string | Uint8Array} drawn Data URI or PNG bytes.
     * @returns {string}
     */
    static #pngDataUri(drawn) {
        if (typeof drawn === 'string') {
            return drawn.startsWith('data:image/png') ? drawn : ''
        }
        if (!(drawn instanceof Uint8Array)) return ''

        let binary = ''
        for (let index = 0; index < drawn.length; index += 8192) {
            binary += String.fromCharCode(
                ...drawn.subarray(index, index + 8192)
            )
        }
        return 'data:image/png;base64,' + btoa(binary)
    }
}
