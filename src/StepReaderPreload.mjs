import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'

/** Overlaps the release's STEP reader downloads with the project's model files. */
export class StepReaderPreload {
    static #chunkPath =
        /^\/releases\/\d+\.\d+\.\d+-[a-f0-9]{12}\/chunks\/[\w-]+\.mjs$/

    /**
     * Read into the HTTP cache only. The worker owns module execution and retries.
     * @param {object[]} references Project-local model references on this board.
     * @param {typeof fetch} fetcher App fetch function.
     * @param {Window} [browser] Document and connection settings.
     * @returns {Promise<void>}
     */
    static async prepare(references, fetcher, browser = globalThis) {
        if (
            browser.navigator?.connection?.saveData ||
            browser.navigator?.onLine === false ||
            !references?.some(
                (ref) =>
                    EcadFormatRegistry.resolveCompanionFormat(
                        ref?.relativePath
                    ) === 'step'
            )
        )
            return
        try {
            const list = browser.document?.querySelector(
                'script[data-step-modules][type="application/json"]'
            )
            if (!list) return
            const paths = JSON.parse(list.textContent)
            if (!Array.isArray(paths)) return
            for (const path of paths) {
                if (
                    typeof path !== 'string' ||
                    !StepReaderPreload.#chunkPath.test(path)
                )
                    return
                const response = await fetcher(path, {
                    cache: 'force-cache',
                    mode: 'same-origin',
                    redirect: 'error',
                    priority: 'low',
                    signal: browser.AbortSignal?.timeout?.(25000)
                })
                if (!response.ok) return
                await response.arrayBuffer()
            }
        } catch {
            // A missing hint or interrupted download leaves normal loading intact.
        }
    }
}
