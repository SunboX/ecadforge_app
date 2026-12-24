import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EarlyDrawingBuilder } from '../../src/workers/EarlyDrawingBuilder.mjs'

/**
 * Reads fake files the way the parser worker does, which draws the document
 * that comes first ahead of all others.
 */
export class FakeEarlyDrawing {
    /**
     * Reads the files of one load.
     * @param {{ [path: string]: string }} files Contents by path.
     * @param {object} [wish] What the page knows about the view that comes first, by default that it shows none yet.
     * @returns {Promise<{ drawings: object[], documents: object[] }>} Drawings as the page receives them, and the finished documents.
     */
    static async read(files, wish = { adoptPreferredView: true }) {
        const drawings = []
        const { documents } = await EcadParserService.parseEntries(
            Object.entries(files).map(([name, text]) => ({
                name,
                buffer: new TextEncoder().encode(text).buffer
            })),
            {
                worker: false,
                firstDocument: new EarlyDrawingBuilder(wish, (drawing) =>
                    drawings.push(structuredClone(drawing))
                ).firstDocument
            }
        )
        return { drawings, documents }
    }
}
