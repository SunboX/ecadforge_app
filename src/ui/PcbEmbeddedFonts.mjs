/**
 * Knows the fonts that a board brings along.
 */
export class PcbEmbeddedFonts {
    /**
     * Checks whether a PCB model has embedded font faces.
     * @param {object} documentModel Document model.
     * @returns {boolean}
     */
    static isPresent(documentModel) {
        return Boolean(
            Array.isArray(documentModel?.pcb?.embeddedFonts) &&
            documentModel.pcb.embeddedFonts.length
        )
    }

    /**
     * Waits until the browser has had a chance to register inline SVG fonts.
     * @returns {Promise<void>}
     */
    static async whenReady() {
        await Promise.resolve()
        const ready = globalThis.document?.fonts?.ready
        if (ready && typeof ready.then === 'function') {
            await ready
        }
    }
}
