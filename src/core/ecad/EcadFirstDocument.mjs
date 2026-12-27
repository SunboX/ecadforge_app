import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'

/** Formats in the order in which their documents follow in a parse result. */
const FORMATS = ['altium', 'circuitjson', 'gerber', 'kicad']

/** Formats whose toolkits hand over a model before the whole file is read. */
const EARLY_FORMATS = new Set(['altium', 'kicad'])

/** What the files of a project will be, told from the endings of their names. */
const CONTENTS = new Map([
    ['schdoc', { kind: 'schematic', schematic: {} }],
    ['kicad_sch', { kind: 'schematic', schematic: {} }],
    ['pcbdoc', { kind: 'pcb', pcb: {} }],
    ['kicad_pcb', { kind: 'pcb', pcb: {} }],
    ['schlib', { kind: 'schematic-library', schematic: {} }],
    ['kicad_sym', { kind: 'schematic-library', schematic: {} }],
    ['pcblib', { kind: 'pcb-library', pcb: {} }],
    ['kicad_mod', { kind: 'pcb-library', pcb: {} }]
])

/**
 * Lets a viewer get the document it will show first before all other files are
 * read. The choice follows the same rules as after the load. So the viewer
 * chooses among outlines, which tell those rules as much about each document as
 * its file name does.
 */
export class EcadFirstDocument {
    /**
     * Resolves the options of the toolkits. Several toolkits read at the same
     * time and finish in any order, so only one of them may hold designs.
     * Fabrication files may lie beside them.
     * @param {{ select: (outlines: object[]) => string, onNativeModel: (native: object, fileName: string, sourceNets?: object[]) => void } | undefined} viewer Wishes of the viewer.
     * @param {{ [format: string]: object[] }} projects Source files by format.
     * @returns {{ [format: string]: { firstDocument: object } }} Loader options by format.
     */
    static loaderOptions(viewer, projects) {
        const formats = FORMATS.filter((format) => projects[format]?.length)
        const [design, ...others] = formats.filter(
            (format) => format !== 'gerber'
        )
        if (!viewer || others.length || !EARLY_FORMATS.has(design)) return {}

        return {
            [design]: {
                firstDocument: {
                    select: (fileNames) => {
                        const drawings = fileNames.filter(
                            (name) =>
                                EcadFormatRegistry.resolveCompanionFormat(
                                    name
                                ) !== 'kicad-worksheet'
                        )
                        return viewer.select(
                            formats.flatMap((format) =>
                                format === design
                                    ? drawings.map((fileName) =>
                                          EcadFirstDocument.#outline(
                                              fileName,
                                              format
                                          )
                                      )
                                    : [EcadFirstDocument.#fabrication(format)]
                            )
                        )
                    },
                    onNativeModel: viewer.onNativeModel
                }
            }
        }
    }

    /**
     * Outlines the document of a file.
     * @param {string} fileName Name of the source file.
     * @param {string} sourceFormat Source format.
     * @returns {{ fileName: string, sourceFormat: string, kind: string, pcb?: object, schematic?: object }}
     */
    static #outline(fileName, sourceFormat) {
        const ending = fileName.slice(fileName.lastIndexOf('.') + 1)
        return {
            fileName,
            sourceFormat,
            kind: 'document',
            ...CONTENTS.get(ending.toLowerCase())
        }
    }

    /**
     * Outlines the board that fabrication files result in. Which files belong
     * together is only known after reading, so it has no name.
     * @param {string} sourceFormat Source format.
     * @returns {{ fileName: string, sourceFormat: string, kind: string, pcb: object }}
     */
    static #fabrication(sourceFormat) {
        return { fileName: '', sourceFormat, kind: 'pcb', pcb: {} }
    }
}
