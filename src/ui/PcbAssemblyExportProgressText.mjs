import { UiText } from './UiText.mjs'

// Message keys of the phases the export service reports itself.
const PHASE_KEYS = new Map([
    ['scene', 'exportProgress.scene'],
    ['write', 'exportProgress.write'],
    ['encode', 'exportProgress.encode'],
    ['ready', 'exportProgress.ready']
])

// Message keys of the stages the 3D library reports while it builds geometry.
const GEOMETRY_STAGE_KEYS = new Map([
    ['board', 'exportProgress.board'],
    ['copper-tracks', 'exportProgress.copperTracks'],
    ['copper-arcs', 'exportProgress.copperArcs'],
    ['copper-fills', 'exportProgress.copperFills'],
    ['pads', 'exportProgress.pads'],
    ['vias', 'exportProgress.vias'],
    ['copper-texts', 'exportProgress.copperTexts'],
    ['silkscreen-tracks', 'exportProgress.silkscreenTracks'],
    ['silkscreen-arcs', 'exportProgress.silkscreenArcs'],
    ['silkscreen-fills', 'exportProgress.silkscreenFills'],
    ['silkscreen-texts', 'exportProgress.silkscreenTexts'],
    ['paste', 'exportProgress.paste'],
    ['models', 'exportProgress.models'],
    ['complete', 'exportProgress.geometryDone']
])

// Message for a geometry stage without its own text or without its counts.
const GEOMETRY_KEY = 'exportProgress.geometry'

/**
 * Words the progress of a PCB assembly export in the language of the user
 * interface.
 */
export class PcbAssemblyExportProgressText {
    /**
     * Localizes one progress event of the export service for the progress
     * dialog.
     * @param {{ value?: number, message?: string, phase?: string, stage?: string, completed?: number, total?: number, format?: string } | null | undefined} progress Progress event.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {{ value: number | undefined, message: string }}
     */
    static localize(progress, translate) {
        return {
            value: progress?.value,
            message: PcbAssemblyExportProgressText.message(progress, translate)
        }
    }

    /**
     * Returns the message of one progress event. An event that names no phase
     * comes from an exporter that only reports text, which is shown as it is.
     * @param {{ message?: string, phase?: string, stage?: string, completed?: number, total?: number, format?: string } | null | undefined} progress Progress event.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static message(progress, translate) {
        const phase = String(progress?.phase || '')
        if (phase === 'geometry') {
            return PcbAssemblyExportProgressText.#geometryMessage(
                progress,
                translate
            )
        }

        const key = PHASE_KEYS.get(phase)
        const message = key
            ? UiText.format(
                  translate,
                  key,
                  PcbAssemblyExportProgressText.#values(progress)
              )
            : ''
        // A phase without its own text or its values keeps the service text.
        return message && !/\{\w+\}/.test(message)
            ? message
            : String(progress?.message || '')
    }

    /**
     * Returns the message of one geometry stage, or the general geometry
     * message when the stage is unknown or its counts are missing.
     * @param {{ stage?: string, completed?: number, total?: number }} progress Progress event.
     * @param {((key: string) => string) | null} translate Translation lookup.
     * @returns {string}
     */
    static #geometryMessage(progress, translate) {
        const key = GEOMETRY_STAGE_KEYS.get(String(progress?.stage || ''))
        const message = key
            ? UiText.format(
                  translate,
                  key,
                  PcbAssemblyExportProgressText.#values(progress)
              )
            : ''
        // A placeholder left over means the library sent no count for it.
        return message && !/\{\w+\}/.test(message)
            ? message
            : UiText.translate(translate, GEOMETRY_KEY)
    }

    /**
     * Collects the placeholder values one event carries.
     * @param {{ completed?: number, total?: number, format?: string }} progress Progress event.
     * @returns {Record<string, string | number>}
     */
    static #values(progress) {
        const values = {}
        if (Number.isFinite(progress?.completed)) {
            values.completed = progress.completed
        }
        if (Number.isFinite(progress?.total)) values.total = progress.total
        if (progress?.format) {
            values.format = String(progress.format).toUpperCase()
        }
        return values
    }
}
