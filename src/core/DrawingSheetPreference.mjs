/**
 * A viewer preference only. The parsed flags and the project's drawing sheet
 * stay available when the user switches back to the file's own layout.
 */
export class DrawingSheetPreference {
    static modes = Object.freeze(['auto', 'source', 'empty'])

    static #key = 'ecadforge.drawingSheet'

    /**
     * @param {unknown} value Saved preference or form selection.
     * @returns {'auto' | 'source' | 'empty'} A supported choice.
     */
    static normalize(value) {
        return value === 'source' || value === 'empty' ? value : 'auto'
    }

    /**
     * KiCad opens imported sheets on a blank worksheet. Native KiCad projects
     * keep their layout, including an explicitly empty worksheet.
     * @param {unknown} value User preference.
     * @param {string} format Native document format.
     * @returns {'source' | 'empty'} Layout to request from the renderer.
     */
    static resolve(value, format) {
        const mode = DrawingSheetPreference.normalize(value)
        if (mode !== 'auto') return mode
        return format === 'altium' ? 'empty' : 'source'
    }

    /**
     * @param {Storage | null} [storage] Optional storage adapter.
     * @returns {'auto' | 'source' | 'empty'} Last local choice.
     */
    static read(storage) {
        try {
            const store =
                storage === undefined ? globalThis.localStorage : storage
            return DrawingSheetPreference.normalize(
                store?.getItem(DrawingSheetPreference.#key)
            )
        } catch {
            return 'auto'
        }
    }

    /**
     * @param {unknown} value Requested mode.
     * @param {Storage | null} [storage] Optional storage adapter.
     * @returns {void}
     */
    static write(value, storage) {
        try {
            const store =
                storage === undefined ? globalThis.localStorage : storage
            store?.setItem(
                DrawingSheetPreference.#key,
                DrawingSheetPreference.normalize(value)
            )
        } catch {
            // The current session can still use the selection without storage.
        }
    }
}
