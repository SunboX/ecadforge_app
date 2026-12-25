/** Milliseconds that a toolkit takes for a byte of a file. */
const BYTE_DURATION = 8e-5

/** Milliseconds that a load takes even with the smallest file. */
const LEAST_DURATION = 20

/** Time for the first drawing of a document, measured by the time that its toolkit takes. */
const DRAWING_SHARES = {
    altium: { pcb: 0.3, schematic: 0.1 },
    kicad: { pcb: 0.4, schematic: 0.1 }
}

/** Time from the finished documents to the finished view, measured by the time that the toolkit takes. */
const VIEW_SHARES = { altium: 0.4, circuitjson: 9, gerber: 0.8, kicad: 0.4 }

/** The same for a view whose drawing exists already. Most of the time goes with the size of the drawing. */
const DRAWN_VIEW_SHARES = { toolkit: 0.1, drawing: 1.4 }

/** The same in milliseconds for each element, for formats that get no drawing first. */
const ELEMENT_DURATIONS = { circuitjson: 0.06, gerber: 0.017 }

/**
 * Tells how long the steps of a load usually take. Measured with boards and
 * sheets of every size. A computer may be faster or slower, but the steps still
 * take about the same shares of the time.
 */
export class EcadLoadEstimate {
    /**
     * Estimates the time that a toolkit takes for files, until it tells.
     * @param {number} bytes Size of the files.
     * @returns {number} Milliseconds.
     */
    static duration(bytes) {
        return LEAST_DURATION + bytes * BYTE_DURATION
    }

    /**
     * Estimates the time that the first drawing of a document takes.
     * @param {{ sourceFormat: string, kind: string }} outline Outline of the document.
     * @param {number} duration Milliseconds that the toolkit takes for the document.
     * @returns {number} Milliseconds.
     */
    static drawing({ sourceFormat, kind }, duration) {
        return duration * (DRAWING_SHARES[sourceFormat]?.[kind] || 0)
    }

    /**
     * Estimates the time that the page takes to show finished documents.
     * @param {string} format Source format.
     * @param {{ duration: number, drawing: number, elements: number }} load Milliseconds that the toolkit takes for the documents and that the first drawing of one of them takes, and the number of their elements. The last two are 0 when there is no drawing or nothing is known yet.
     * @returns {number} Milliseconds.
     */
    static view(format, { duration, drawing, elements }) {
        if (drawing) {
            return (
                duration * DRAWN_VIEW_SHARES.toolkit +
                drawing * DRAWN_VIEW_SHARES.drawing
            )
        }

        return (
            elements * (ELEMENT_DURATIONS[format] || 0) ||
            duration * (VIEW_SHARES[format] || 0)
        )
    }
}
