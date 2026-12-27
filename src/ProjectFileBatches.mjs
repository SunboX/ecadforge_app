import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'

/** Downloads the requested drawings independently of the rest of the project. */
export class ProjectFileBatches {
    /**
     * Request the selected view first and start the remaining downloads in
     * parallel. Keep the sheets and their layout together for hierarchy resolution.
     * @param {{ name?: string, fileName?: string, role?: string, worksheet?: boolean }[]} files Hosted or bundled project files.
     * @param {{ preferredView?: string, preferredDocument?: string }} options Link preferences.
     * @param {(files: object[]) => Promise<object[]>} read Fetch a batch as parser entries.
     * @returns {Promise<{ entries: object[], remaining?: Promise<object[]> }>}
     */
    static async load(files, options, read) {
        const view = options.preferredView
        if (view !== 'schematic' && view !== 'pcb') {
            return { entries: await read(files) }
        }

        const first = []
        const later = []
        let hasDrawing = false
        for (const file of files) {
            const drawing = ProjectFileBatches.#drawingView(
                file.fileName ?? file.name
            )
            if (drawing === view) hasDrawing = true
            if (
                (drawing && drawing !== view) ||
                (view === 'pcb' && file.worksheet) ||
                file.role === 'models'
            ) {
                later.push(file)
            } else {
                first.push(file)
            }
        }
        if (!hasDrawing || !later.length) return { entries: await read(files) }

        const requested = read(first)
        // A linked sheet can move the common directory up a level. Let
        // discovery name the already buffered project in that same directory.
        const buffered = first.filter(
            (file) =>
                view === 'pcb' &&
                file.buffer &&
                /\.kicad_pro$/iu.test(file.fileName)
        )
        const remaining = read([...buffered, ...later])
        // Observe an early background failure without hiding it from the caller.
        void remaining.catch(() => {})
        const entries = await requested
        if (
            entries.every((entry) =>
                EcadFormatRegistry.isProjectContext(entry.name)
            )
        ) {
            // The requested drawing was optional and absent. Open the other view.
            return { entries: this.withContext(entries, await remaining) }
        }
        return { entries, remaining }
    }

    /**
     * @param {string} name Project file name.
     * @returns {string} Primary drawing view, or an empty string for other files.
     */
    static #drawingView(name) {
        const type = EcadFormatRegistry.resolveNativeRole(name)?.fileType
        if (type === 'schdoc' || type === 'kicad_sch') return 'schematic'
        if (type === 'pcbdoc' || type === 'kicad_pcb') return 'pcb'
        return ''
    }

    /**
     * Reuse the project and worksheet buffers for the second batch without
     * fetching them again or parsing a batch containing only project context.
     * @param {object[]} initial Entries already parsed.
     * @param {object[]} remaining Additional entries.
     * @returns {object[]} Later parser batch.
     */
    static withContext(initial, remaining) {
        if (!remaining.length) return []
        const context = initial.filter(
            (entry) =>
                EcadFormatRegistry.isProjectContext(entry.name) &&
                !remaining.some(
                    (file) => file.buffer && file.buffer === entry.buffer
                )
        )
        return [...context, ...remaining]
    }
}
