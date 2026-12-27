import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'

/** Downloads a project's sheets independently of its boards and models. */
export class ProjectFileBatches {
    /**
     * Start both downloads together. Keep the complete set of sheets in one
     * batch so the parser can resolve hierarchy and choose the usual first sheet.
     * @param {{ name?: string, fileName?: string, role?: string }[]} files Hosted or bundled project files.
     * @param {{ preferredView?: string, preferredDocument?: string }} options Link preferences.
     * @param {(files: object[]) => Promise<object[]>} read Fetch a batch as parser entries.
     * @returns {Promise<{ entries: object[], remaining?: Promise<object[]> }>}
     */
    static async load(files, options, read) {
        if (options.preferredView !== 'schematic') {
            return { entries: await read(files) }
        }

        const first = []
        const later = []
        let hasSheet = false
        for (const file of files) {
            const name = file.fileName ?? file.name
            const type = EcadFormatRegistry.resolveNativeRole(name)?.fileType
            if (type === 'schdoc' || type === 'kicad_sch') hasSheet = true
            if (
                type === 'pcbdoc' ||
                type === 'kicad_pcb' ||
                file.role === 'models'
            ) {
                later.push(file)
            } else {
                first.push(file)
            }
        }
        if (!hasSheet || !later.length) return { entries: await read(files) }

        const sheets = read(first)
        const remaining = read(later)
        // A board can fail before the sheets have arrived. Its consumer will
        // still receive the original rejection when the first view is ready.
        void remaining.catch(() => {})
        const entries = await sheets
        if (
            entries.every((entry) =>
                EcadFormatRegistry.isProjectContext(entry.name)
            )
        ) {
            // All optional sheets were absent. Open the available board.
            return { entries: [...entries, ...(await remaining)] }
        }
        return { entries, remaining }
    }

    /**
     * Reuse the project and worksheet buffers for the board parser without
     * fetching them again or parsing a batch containing only project context.
     * @param {object[]} initial Entries already parsed.
     * @param {object[]} remaining Additional entries.
     * @returns {object[]} Later parser batch.
     */
    static withContext(initial, remaining) {
        if (!remaining.length) return []
        const context = initial.filter((entry) =>
            EcadFormatRegistry.isProjectContext(entry.name)
        )
        return [...context, ...remaining]
    }
}
