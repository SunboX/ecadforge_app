import {
    KicadExtensionResolver,
    KicadWorksheetParser
} from 'kicad-toolkit/extensions'

/** Loads only drawing sheets that a user explicitly selects for the current project. */
export class ExternalWorksheet {
    static #maxBytes = 16 * 1024 * 1024

    /**
     * Keeps different openings and projects separate. A standalone schematic owns its selection.
     * @param {object} entry Opened document entry.
     * @returns {string} Key for the session, or an empty string for other formats.
     */
    static scope(entry) {
        const native = KicadExtensionResolver.nativeModel(entry?.documentModel)
        if (!native?.schematic) return ''
        const project = native.schematic.sheet?.projectFileName
        return project && entry.opening != null
            ? JSON.stringify([entry.opening, project])
            : JSON.stringify([entry.id])
    }

    /**
     * Parses a local file or a manually supplied HTTPS URL. No reference in a project
     * is ever passed to fetch and no remote URL is persisted.
     * @param {{ file?: File, url?: string }} choice Explicit choice from the viewer.
     * @param {AbortSignal} signal Superseded or cancelled request.
     * @returns {Promise<object>} Parsed drawing sheet or a localized error key.
     */
    static async load(choice, signal) {
        let bytes, fileName
        try {
            if (choice.file) {
                const file = choice.file
                fileName = file.name
                if (!/\.kicad_wks$/iu.test(fileName))
                    return { error: 'invalid' }
                if (file.size > this.#maxBytes) return { error: 'size' }
                bytes = new Uint8Array(await file.arrayBuffer())
            } else {
                const url = this.#url(choice.url)
                if (!url) return { error: 'url' }
                fileName = decodeURIComponent(
                    url.pathname.split('/').pop() || 'layout.kicad_wks'
                )
                // A manual cross-origin download must be allowed by the host's CORS policy.
                const response = await fetch(url.href, {
                    credentials: 'omit',
                    referrerPolicy: 'no-referrer',
                    redirect: 'error',
                    signal
                })
                if (!response.ok || !response.body) return { error: 'load' }
                bytes = await this.#read(response)
            }
        } catch {
            return { error: 'load' }
        }
        if (!bytes || bytes.length > this.#maxBytes) return { error: 'size' }
        try {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
            const worksheet = KicadWorksheetParser.parse(text, { fileName })
            return { worksheet, fileName }
        } catch {
            return { error: 'invalid' }
        }
    }

    /**
     * @param {string} address Address entered in the sidebar.
     * @returns {URL | null} Valid HTTPS URL without embedded credentials.
     */
    static #url(address) {
        try {
            const url = new URL(address)
            if (url.protocol !== 'https:' || url.username || url.password)
                return null
            return url
        } catch {
            return null
        }
    }

    /**
     * Limit both the declared and the delivered size, including chunked and compressed responses.
     * @param {Response} response Remote worksheet.
     * @returns {Promise<Uint8Array | null>} Bytes, or null if too large.
     */
    static async #read(response) {
        const reader = response.body.getReader()
        if (Number(response.headers.get('content-length')) > this.#maxBytes) {
            await reader.cancel()
            return null
        }
        const chunks = []
        let size = 0
        while (true) {
            const { done, value } = await reader.read()
            if (done) break
            size += value.byteLength
            if (size > this.#maxBytes) {
                await reader.cancel()
                return null
            }
            chunks.push(value)
        }
        const bytes = new Uint8Array(size)
        let offset = 0
        for (const chunk of chunks) {
            bytes.set(chunk, offset)
            offset += chunk.byteLength
        }
        return bytes
    }
}
