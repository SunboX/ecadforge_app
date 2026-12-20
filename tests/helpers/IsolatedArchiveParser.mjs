import {
    isMainThread,
    parentPort,
    Worker,
    workerData
} from 'node:worker_threads'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'

/**
 * Parses an archive in a thread of its own. An endless loop would otherwise
 * block the test process together with its timeout.
 */
export class IsolatedArchiveParser {
    /**
     * Parses one archive like a file that a user opened.
     * @param {string} name Archive name.
     * @param {Uint8Array} bytes Archive bytes.
     * @param {number} [timeout] Longest wait in milliseconds.
     * @returns {Promise<{ finished: boolean, documentCount: number, message: string }>} Outcome.
     */
    static async parse(name, bytes, timeout = 20_000) {
        const worker = new Worker(new URL(import.meta.url), {
            workerData: { name, bytes }
        })
        let timer
        try {
            return await new Promise((resolve, reject) => {
                worker.once('message', resolve)
                worker.once('error', reject)
                timer = setTimeout(
                    () =>
                        resolve({
                            finished: false,
                            documentCount: 0,
                            message: ''
                        }),
                    timeout
                )
            })
        } finally {
            clearTimeout(timer)
            await worker.terminate()
        }
    }

    /**
     * Parses the archive handed to this thread and reports the outcome.
     * @returns {Promise<void>}
     */
    static async respond() {
        const { name, bytes } = workerData
        const buffer = bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength
        )
        let documentCount = 0
        let message = ''
        try {
            const result = await EcadParserService.parseEntries(
                [{ name, buffer }],
                { worker: false }
            )
            documentCount = result.documents.length
        } catch (error) {
            message = error.message
        }
        parentPort.postMessage({ finished: true, documentCount, message })
    }
}

if (!isMainThread) {
    await IsolatedArchiveParser.respond()
}
